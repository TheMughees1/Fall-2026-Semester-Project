"""Shared features for PSL training and webcam inference."""
import numpy as np

STEPS = 12

def features(sequence):
    a = np.asarray(sequence, dtype=np.float32).reshape(-1, 2, 21, 3).copy()
    if len(a) != STEPS or not np.isfinite(a).all():
        raise ValueError('Expected 12 finite frames of two hand slots')
    valid = np.any(a != 0, axis=(2, 3))
    if valid.sum() < 2:
        return None
    wrists = a[:, :, 0, :][valid]
    origin = wrists.mean(axis=0)
    sizes = np.linalg.norm(a[:, :, 9, :] - a[:, :, 0, :], axis=-1)[valid]
    scale = max(float(np.median(sizes)), 0.025)
    a = (a - origin) / scale
    a[~valid] = 0
    return np.clip(a, -6, 6).reshape(-1).astype(np.float32)

def frame_vector(hand_landmarks, handedness):
    """Use MediaPipe raw handedness slots: Left then Right."""
    out = np.zeros((2, 21, 3), dtype=np.float32)
    scores = [-1., -1.]
    for lm, cls in zip(hand_landmarks or [], handedness or []):
        if not cls.classification:
            continue
        c = cls.classification[0]
        slot = {'Left': 0, 'Right': 1}.get(c.label)
        if slot is not None and c.score > scores[slot]:
            out[slot] = [[p.x, p.y, p.z] for p in lm.landmark]
            scores[slot] = c.score
    return out.reshape(126)
