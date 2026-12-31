"""Conservative matching for additional isolated PSL video-frame sequences."""
import numpy as np
from .dtw_features import sequence_distances


def class_scores(query, bank, labels):
    distances = sequence_distances(query.reshape(12, 126), bank)
    names = np.unique(labels)
    scores = np.asarray([np.mean(np.sort(distances[labels == name])[:3]) for name in names])
    return names, scores


def match_scores(names, scores, radii, scale, ratio):
    order = np.argsort(scores)
    if len(order) < 2:
        return None
    best, second = order[:2]
    if scores[best] > radii[str(names[best])] * scale or scores[best] > ratio * scores[second]:
        return None
    return str(names[best])


class BundledMatcher:
    def __init__(self, path):
        with np.load(path, allow_pickle=False) as data:
            self.bank = data['features'].copy()
            self.labels = data['labels'].copy()
            self.radii = dict(zip(data['radius_labels'].tolist(), data['radii'].tolist()))
            self.scale = float(data['scale'])
            self.ratio = float(data['ratio'])
            self.enabled = set(data['enabled'].tolist())

    def predict(self, query):
        names, scores = class_scores(query, self.bank, self.labels)
        label = match_scores(names, scores, self.radii, self.scale, self.ratio)
        return label if label in self.enabled else None
