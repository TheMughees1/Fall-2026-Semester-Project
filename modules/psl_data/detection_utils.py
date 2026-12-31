"""Dependency-light hand label, tracking, and output validation helpers."""

from __future__ import annotations

import math
from typing import Any


def normalize_handedness(
    label: str, *, input_is_mirrored: bool, confidence: float = 1.0
) -> str:
    """Convert MediaPipe's selfie-mirrored convention to the physical hand label."""
    if label not in {"Left", "Right"} or not math.isfinite(confidence) or confidence < 0.5:
        return "Unknown"
    if input_is_mirrored:
        return label
    return "Right" if label == "Left" else "Left"


def landmarks_to_data(landmarks: Any) -> list[dict[str, float]]:
    """Convert MediaPipe landmarks to the documented JSON-friendly structure."""
    return [
        {"x": float(point.x), "y": float(point.y), "z": float(point.z)}
        for point in landmarks.landmark
    ]


def validate_detection_data(data: list[dict[str, Any]]) -> None:
    """Raise ValueError when data violates the recognizer integration contract."""
    seen_track_ids: set[int] = set()
    for hand_index, hand in enumerate(data):
        if hand.get("hand") not in {"Left", "Right", "Unknown"}:
            raise ValueError(f"Hand {hand_index + 1} has an invalid handedness label")
        track_id = hand.get("track_id")
        if not isinstance(track_id, int) or isinstance(track_id, bool):
            raise ValueError(f"Hand {hand_index + 1} is missing its stable track_id")
        if track_id in seen_track_ids:
            raise ValueError(f"Hand {hand_index + 1} has a duplicate track_id")
        seen_track_ids.add(track_id)
        points = hand.get("landmarks")
        if not isinstance(points, list) or len(points) != 21:
            raise ValueError(f"Hand {hand_index + 1} must contain exactly 21 landmarks")
        if hand.get("landmark_count") != len(points):
            raise ValueError(f"Hand {hand_index + 1} has an inconsistent landmark_count")
        for point_index, point in enumerate(points):
            if not isinstance(point, dict) or set(point) != {"x", "y", "z"}:
                raise ValueError(f"Landmark {point_index + 1} must contain x, y, and z")
            if any(
                not isinstance(point[key], (float, int))
                or isinstance(point[key], bool)
                or not math.isfinite(point[key])
                for key in ("x", "y", "z")
            ):
                raise ValueError(
                    f"Landmark {point_index + 1} contains a non-numeric or non-finite coordinate"
                )


class HandTracker:
    """Assign short-lived IDs and smooth isolated handedness glitches."""

    def __init__(self) -> None:
        self._tracks: dict[int, dict[str, Any]] = {}
        self._next_track_id = 1

    def attach_stable_tracks(self, detections: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Associate nearby detections across frames and smooth brief label glitches."""
        for track in self._tracks.values():
            track["missed"] += 1

        candidates = []
        for detection_index, detection in enumerate(detections):
            x, y = detection["_center"]
            for track_id, track in self._tracks.items():
                old_x, old_y = track["center"]
                distance = ((x - old_x) ** 2 + (y - old_y) ** 2) ** 0.5
                if distance <= 0.20:
                    hand = detection['hand']
                    mismatch = hand != 'Unknown' and track['hand'] != 'Unknown' and hand != track['hand']
                    candidates.append((distance + (0.035 if mismatch else 0), detection_index, track_id))

        matches: dict[int, int] = {}
        used_tracks: set[int] = set()
        for _, detection_index, track_id in sorted(candidates):
            if detection_index not in matches and track_id not in used_tracks:
                matches[detection_index] = track_id
                used_tracks.add(track_id)

        output = []
        for detection_index, detection in enumerate(detections):
            center = detection.pop("_center")
            track_id = matches.get(detection_index)
            if track_id is None:
                track_id = self._next_track_id
                self._next_track_id += 1
                self._tracks[track_id] = {
                    "center": center,
                    "hand": detection["hand"],
                    "pending_hand": None,
                    "pending_count": 0,
                    "missed": 0,
                }
            else:
                track = self._tracks[track_id]
                track["center"] = center
                track["missed"] = 0
                proposed = detection["hand"]
                if proposed == track["hand"] or proposed == "Unknown":
                    track["pending_hand"] = None
                    track["pending_count"] = 0
                elif track["hand"] == "Unknown":
                    track["hand"] = proposed
                else:
                    if track["pending_hand"] == proposed:
                        track["pending_count"] += 1
                    else:
                        track["pending_hand"] = proposed
                        track["pending_count"] = 1
                    if track["pending_count"] >= 8:
                        track["hand"] = proposed
                        track["pending_hand"] = None
                        track["pending_count"] = 0
                # Avoid displaying a stale left/right label while a change is pending.
                detection["hand"] = track["hand"] if proposed == track["hand"] else "Unknown"

            detection["track_id"] = track_id
            output.append(detection)

        self._tracks = {
            track_id: track
            for track_id, track in self._tracks.items()
            if track["missed"] <= 15
        }
        return output
