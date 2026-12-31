"""Time-aligned distance between a sign and a bank of landmark examples."""
import numpy as np

def sequence_distances(sequence, prototypes):
    # Each prototype and query has 12 frames of 126 normalized coordinates.
    q = np.asarray(sequence, dtype=np.float32).reshape(12, 126)
    p = np.asarray(prototypes, dtype=np.float32).reshape(-1, 12, 126)
    flat = p.reshape(-1, 126)
    cost = (np.sum(flat*flat, axis=1)[:, None] + np.sum(q*q, axis=1)[None, :]
            - 2*np.einsum('ik,jk->ij', flat, q, optimize=False)) / 126
    cost = np.maximum(cost, 0).reshape(len(p), 12, 12)
    prev = np.full((len(p), 13), np.inf, dtype=np.float32); prev[:, 0] = 0
    for i in range(1, 13):
        cur = np.full_like(prev, np.inf)
        for j in range(max(1, i-3), min(12, i+3)+1):
            cur[:, j] = cost[:, i-1, j-1] + np.minimum(
                prev[:, j-1], np.minimum(prev[:, j]+.01, cur[:, j-1]+.01))
        prev = cur
    return prev[:, 12] / 12

def class_distances(sequence, prototypes, labels, n_classes):
    distance = sequence_distances(sequence, prototypes)
    result = np.full(n_classes, np.inf, dtype=np.float32)
    for label in range(n_classes):
        d = distance[labels == label]
        if len(d):
            result[label] = np.mean(np.sort(d)[:min(2, len(d))])
    return result

def distance_probabilities(distances, temperature):
    logits = -(distances - np.min(distances)) / max(float(temperature), 1e-6)
    p = np.exp(logits)
    return p / p.sum()
