"""Segment isolated signs from a local camera stream before classification."""
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import re
import time
import numpy as np
from .psl_features import features, STEPS
from .dtw_features import class_distances, distance_probabilities, sequence_distances
from .bundled_match import BundledMatcher

MODEL = Path(__file__).resolve().parent / 'psl_model.npz'
PERSONAL = MODEL.with_name('personal_signs.npz')
MIN_EXAMPLES = 5

def custom_label(value):
    """Return a safe, consistent label for a locally taught sign."""
    label = ' '.join(value.strip().lower().split())
    if not re.fullmatch(r'[a-z0-9][a-z0-9 _-]{0,49}', label):
        raise ValueError('Use 1–50 English letters, digits, spaces, underscores or hyphens.')
    if label == 'unknown' or label.startswith('ur_letter_'):
        raise ValueError('This label is reserved.')
    return label

def display_label(label):
    if label.startswith('ur_letter_'):
        return 'Urdu letter: ' + label[len('ur_letter_'):].replace('_', ' ').title()
    return label.replace('_', ' ').replace('-', ' ').title()


class StableSlots:
    """Keep a hand in its slot through brief handedness classification flips."""
    def __init__(self):
        self.wrists = {}

    def frame(self, landmarks, handedness):
        out = np.zeros((2, 21, 3), dtype=np.float32)
        candidates = []
        for i, lm in enumerate(landmarks or []):
            points = np.asarray([[p.x, p.y, p.z] for p in lm.landmark], dtype=np.float32)
            raw = None
            if handedness and i < len(handedness) and handedness[i].classification:
                raw = {'Left': 0, 'Right': 1}.get(handedness[i].classification[0].label)
            candidates.append((points, raw))
        matches = []
        for i, (points, _) in enumerate(candidates):
            for slot, (wrist, missed) in self.wrists.items():
                distance = float(np.linalg.norm(points[0, :2] - wrist))
                if distance < .22 and missed < 8:
                    matches.append((distance, i, slot))
        assigned = {}; used = set()
        for _, i, slot in sorted(matches):
            if i not in assigned and slot not in used:
                assigned[i] = slot; used.add(slot)
        for i, (_, raw) in enumerate(candidates):
            if i not in assigned and raw is not None and raw not in used:
                assigned[i] = raw; used.add(raw)
        # MediaPipe can briefly give both hands the same handedness.
        # Retain the second set of landmarks in the remaining slot.
        for i in range(len(candidates)):
            if i not in assigned:
                free = next((slot for slot in range(2) if slot not in used), None)
                if free is not None:
                    assigned[i] = free; used.add(free)
        self.wrists = {s: (w, n+1) for s, (w,n) in self.wrists.items() if n < 8}
        for i, slot in assigned.items():
            points = candidates[i][0]
            out[slot] = points
            self.wrists[slot] = (points[0, :2].copy(), 0)
        return out.reshape(126)


def movement(previous, current):
    a = previous.reshape(2, 21, 3); b = current.reshape(2, 21, 3)
    va = np.any(a != 0, axis=(1,2)); vb = np.any(b != 0, axis=(1,2))
    if not np.array_equal(va, vb):
        return 1.0
    if not vb.any():
        return 0.0
    scale = max(float(np.median(np.linalg.norm(b[vb, 9, :2]-b[vb, 0, :2], axis=1))), .025)
    return float(np.mean(np.linalg.norm(b[vb, :, :2]-a[vb, :, :2], axis=2)) / scale)


class PSLRecognizer:
    def __init__(self):
        with np.load(MODEL, allow_pickle=False) as model:
            self.classes = model['classes'].copy()
            self.p = [model[f'p{i}'].copy() for i in range(6)]
        self.augmented = None
        self.temporal = None
        image_bank = MODEL.with_name('psl_image_bank.npz')
        self.image_matcher = BundledMatcher(image_bank) if image_bank.exists() else None
        bank = MODEL.with_name('psl_prototypes.npz')
        if bank.exists():
            with np.load(bank, allow_pickle=False) as data:
                if np.array_equal(self.classes, data['classes']):
                    self.temporal = (data['prototypes'].copy(), data['labels'].copy(),
                                     float(data['temperature']), float(data['weight']))
        aug = MODEL.with_name('psl_model_aug.npz')
        if aug.exists():
            with np.load(aug, allow_pickle=False) as model:
                if np.array_equal(self.classes, model['classes']):
                    self.augmented = [model[f'p{i}'].copy() for i in range(6)]
        self.distance_limits = None
        limits_file = MODEL.with_name('psl_rejection.npz')
        if limits_file.exists() and self.temporal is not None and self.augmented is None:
            with np.load(limits_file, allow_pickle=False) as limits:
                if np.array_equal(self.classes, limits['classes']):
                    self.distance_limits = limits['limits'].copy()
        self.slots = StableSlots()
        self.pre = deque(maxlen=8)
        self.segment = None
        self.previous = None
        self.started = self.last_motion = self.last_result = self.last_finished = 0.0
        self.empty_since = None
        self.wait_for_motion = False
        self.motion_frames = 0
        self.label = 'Unknown'; self.confidence = 0.0
        self.status = 'Show one PSL sign'
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix='psl-predict')
        self.future = None
        self.generation = 0
        self.future_generation = -1
        self.teaching = None
        self.examples = []
        self.example_labels = []
        self.radii = {}
        if PERSONAL.exists():
            with np.load(PERSONAL, allow_pickle=False) as saved:
                self.examples = list(saved['features'])
                self.example_labels = saved['labels'].tolist()

    def teach(self, label):
        if label not in self.classes:
            try:
                label = custom_label(label)
            except ValueError as exc:
                self.status = str(exc)
                return
        self.teaching = label
        self.generation += 1
        if self.future is not None:
            self.future.cancel()
        self.segment = None
        self.pre.clear()
        self.wait_for_motion = False
        self.label = 'Unknown'
        self.status = f'Teaching {label}: show the sign, then pause'

    def save_example(self, f):
        self.examples.append(f.copy())
        self.example_labels.append(self.teaching)
        self.radii.pop(self.teaching, None)
        # Keep the latest 20 examples for each sign.
        matching = [i for i, label in enumerate(self.example_labels) if label == self.teaching]
        if len(matching) > 20:
            i = matching[0]; del self.examples[i]; del self.example_labels[i]
        temp = PERSONAL.with_suffix('.tmp.npz')
        np.savez_compressed(temp, features=np.asarray(self.examples), labels=np.asarray(self.example_labels))
        os.replace(temp, PERSONAL)

    def personal_prediction(self, f):
        if not self.examples:
            return None
        labels = np.asarray(self.example_labels)
        bank = np.asarray(self.examples, dtype=np.float32)
        if len(bank) > 400:
            # Shortlist labels before the more expensive time-aligned comparison.
            delta = bank - f
            coarse = np.einsum('ij,ij->i', delta, delta)
            nearest = np.argpartition(coarse, 191)[:192]
            candidates = np.flatnonzero(np.isin(labels, labels[nearest]))
        else:
            candidates = np.arange(len(bank))
        distances = np.full(len(bank), np.inf, dtype=np.float32)
        distances[candidates] = sequence_distances(f.reshape(12,126), bank[candidates])
        best_label = None; best_distance = float('inf')
        for label in np.unique(labels):
            ix = np.flatnonzero(labels == label)
            if len(ix) < MIN_EXAMPLES:
                continue
            distance = float(np.mean(np.sort(distances[ix])[:3]))
            if distance < best_distance:
                best_label, best_distance = str(label), distance
        if best_label is None or best_distance > .09:
            return None
        if best_label not in self.radii:
            group = np.asarray(self.examples)[labels == best_label]
            # Estimate how close an unseen example should be to its own sign.
            leave_one_out = []
            for i in range(len(group)):
                others = np.delete(group, i, axis=0)
                d = sequence_distances(group[i], others)
                leave_one_out.append(float(np.mean(np.sort(d)[:3])))
            self.radii[best_label] = max(.0064, min(.09, float(np.quantile(leave_one_out, .9))*1.15))
        if best_distance > self.radii[best_label]:
            return None
        other = distances[labels != best_label]
        if len(other) and best_distance > .75 * float(other.min()):
            return None
        return best_label

    def predict(self, frames):
        indices = np.linspace(0, len(frames)-1, STEPS).astype(int)
        f = features(np.stack([frames[i] for i in indices]))
        if f is None:
            return 'Unknown', 0.0
        personal = self.personal_prediction(f)
        if personal is not None:
            return personal, 1.0
        def probabilities(p):
            h = np.maximum(f @ p[0] + p[1], 0)
            h = np.maximum(h @ p[2] + p[3], 0)
            logits = h @ p[4] + p[5]
            prob = np.exp(logits-logits.max())
            return prob / prob.sum()
        prob = probabilities(self.p)
        distance = None
        if self.augmented is not None:
            prob = .7 * prob + .3 * probabilities(self.augmented)
        if self.temporal is not None:
            bank, labels, temperature, weight = self.temporal
            if weight > 0:
                distance = class_distances(f.reshape(12,126), bank, labels, len(self.classes))
                prob = (1-weight)*prob + weight*distance_probabilities(distance, temperature)
        order = np.argsort(prob); top = int(order[-1]); score = float(prob[top])
        if self.classes[top] == 'nothing':
            return 'Unknown', score
        distant = (self.distance_limits is not None and distance is not None
                   and distance[top] > self.distance_limits[top])
        if score < .65 or score-float(prob[order[-2]]) < .12 or distant:
            if self.image_matcher is not None:
                extra = self.image_matcher.predict(f)
                if extra is not None:
                    return extra, 0.0
            return 'Unknown', score
        return str(self.classes[top]), score

    def finish(self, now):
        self.last_finished = now
        if self.segment and len(self.segment) >= 8 and now-self.started >= .45:
            if self.teaching:
                ix = np.linspace(0, len(self.segment)-1, STEPS).astype(int)
                f = features(np.stack([self.segment[i] for i in ix]))
                if f is not None:
                    self.save_example(f)
                    count = self.example_labels.count(self.teaching)
                    self.status = f'Saved {self.teaching} example {count}/{MIN_EXAMPLES}'
                    self.last_result = now
                    self.teaching = None
            else:
                # Only a newer completed sign supersedes an outstanding prediction.
                self.generation += 1
                if self.future is not None:
                    self.future.cancel()
                self.future_generation = self.generation
                self.future = self.executor.submit(self.predict, list(self.segment))
                self.status = 'Recognizing sign…'
        self.segment = None
        self.wait_for_motion = True
        self.motion_frames = 0
        self.pre.clear()

    def reject_multiple(self):
        """Avoid assigning a two-hand model label to three or more hands."""
        message = 'More than two hands visible. Show one signer with up to two hands.'
        if self.status != message:
            self.generation += 1
            if self.future is not None:
                self.future.cancel()
            self.segment = None
            self.pre.clear()
            self.slots = StableSlots()
            self.previous = None
            self.wait_for_motion = False
            self.motion_frames = 0
            self.teaching = None
        self.label = 'Unknown'
        self.confidence = 0.0
        self.status = message

    def update(self, landmarks, handedness):
        now = time.monotonic()
        if self.future is not None and self.future.done():
            future, generation = self.future, self.future_generation
            self.future = None
            if not future.cancelled() and generation == self.generation and not self.teaching:
                try:
                    self.label, self.confidence = future.result()
                    if self.segment is None:
                        self.status = 'Sign recognized' if self.label != 'Unknown' else 'Sign unclear; try again'
                except Exception as exc:
                    self.label = 'Unknown'; self.confidence = 0.0
                    self.status = f'Recognition error: {exc}'
                self.last_result = now
        frame = self.slots.frame(landmarks, handedness)
        visible = bool(np.any(frame != 0))
        motion = movement(self.previous, frame) if self.previous is not None else 1.0
        self.previous = frame
        if not visible:
            if self.empty_since is None:
                self.empty_since = now
            if self.segment is not None and now-self.empty_since >= .25:
                self.finish(now)
            if now-self.empty_since >= .3:
                self.wait_for_motion = False; self.pre.clear()
            if now-self.last_result > 3 and not self.teaching:
                self.label = 'Unknown'; self.confidence = 0.0; self.status = 'Show one PSL sign'
            return self.label, self.confidence
        self.empty_since = None
        if self.segment is None:
            self.motion_frames = self.motion_frames + 1 if motion > .055 else 0
            if not self.wait_for_motion or (self.motion_frames >= 3 and now-self.last_finished > .35):
                self.segment = list(self.pre) + [frame]
                self.started = self.last_motion = now
                self.status = 'Reading sign…'
                self.wait_for_motion = False
            else:
                self.pre.append(frame)
                if now-self.last_result > 3:
                    self.label = 'Unknown'; self.status = 'Show the next sign'
                return self.label, self.confidence
        else:
            self.segment.append(frame)
            if motion > .055:
                self.last_motion = now
        if (len(self.segment) >= 8 and now-self.started >= .75 and now-self.last_motion >= .65) or now-self.started >= 3.5:
            self.finish(now)
        return self.label, self.confidence

    def close(self):
        self.executor.shutdown(wait=False, cancel_futures=True)
