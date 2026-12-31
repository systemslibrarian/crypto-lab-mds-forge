"""Public constructor."""

from labkit.game import MdsGame


def create_game(exercise="two-by-two", random_bytes=None):
    """Create one fresh game: a new matrix to beat."""
    return MdsGame(exercise) if random_bytes is None else MdsGame(exercise, random_bytes)


__all__ = ["create_game"]
