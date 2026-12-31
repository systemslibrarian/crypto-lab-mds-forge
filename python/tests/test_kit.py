import io
import json
import re
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as game_module  # noqa: E402
from labkit.game import (  # noqa: E402
    ARGS_MESSAGE,
    CLOSED_MESSAGE,
    DRAW_BYTES,
    EXERCISES,
    FIRST_MESSAGE,
    RETURN_MESSAGE,
    GameError,
    MdsGame,
    apply,
    det,
    draw_matrix,
    gf_inv,
    gf_mul,
    matrix_from_draw,
    score,
    sub,
)

WORKED = (ROOT / "solutions" / "worked.py").read_text(encoding="utf-8")
CONTROL = (ROOT / "solutions" / "control.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "matrix.py").read_text(encoding="utf-8")
FIXTURES = json.loads((ROOT / "fixtures" / "cases.json").read_text(encoding="utf-8"))
# Exact best success, derived before implementation (docs/attack-challenge.md).
EXPECTED = {"two-by-two": 1, "three-by-three": 1, "mds": 0}
CONTROL_EXPECTED = {"two-by-two": 1, "three-by-three": 0, "mds": 0}
GOOD = "def forge(oracle):\n    oracle.matrix()\n    return {'x': [1, 0, 0, 0]}\n"


def stream(seed):
    """Deterministic 32-byte draws for the kit's own tests (not the page's seeds)."""
    state = [seed]

    def draw(n):
        out = bytes((state[0] * 73 + i * 29 + (i * i) % 17) % 256 for i in range(n))
        state[0] += 1
        return out

    return draw


def replay(draws):
    queue = [bytes.fromhex(d) for d in draws]
    return lambda n: queue.pop(0)


def wins(exercise, source, seeds=range(4)):
    with run_game.Runner(source) as runner:
        return sum(runner.play(MdsGame(exercise, stream(s)))[0] for s in seeds)


def play(source, exercise="two-by-two", seed=1):
    return run_game.play(source, exercise, MdsGame(exercise, stream(seed)))


def load(source):
    namespace = {"__name__": "program"}
    exec(source, namespace)
    return namespace["forge"]


class Fixed:
    def __init__(self, M):
        self.M = M

    def matrix(self, *args):
        return [list(r) for r in self.M]


class KitTests(unittest.TestCase):
    def test_fips197_vectors(self):
        kat = FIXTURES["kat"]
        for a, b, c in kat["field"]:
            self.assertEqual(gf_mul(int(a, 16), int(b, 16)), int(c, 16), (a, b))
        # S-box from the definition (FIPS 197-upd1 eq. 5.3) against Table 4.
        def sbox(b):
            t = gf_inv(b) if b else 0
            out = 0
            for i in range(8):
                bit = ((t >> i) ^ (t >> ((i + 4) % 8)) ^ (t >> ((i + 5) % 8)) ^ (t >> ((i + 6) % 8)) ^ (t >> ((i + 7) % 8)) ^ (0x63 >> i)) & 1
                out |= bit << i
            return out
        self.assertEqual(bytes(sbox(b) for b in range(256)).hex(), kat["sbox"])
        mc = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]]
        for r in kat["mixColumns"]:
            state = bytes.fromhex(r["in"])
            out = b"".join(bytes(apply(mc, list(state[4 * c:4 * c + 4]))) for c in range(4))
            self.assertEqual(out.hex(), r["out"], r["round"])

    def test_the_page_matrices_rebuilt_from_its_draws(self):
        self.assertEqual(len(FIXTURES["cases"]), 9)
        rejected = 0
        worked, control, starter = load(WORKED), load(CONTROL), load(STARTER)
        for case in FIXTURES["cases"]:
            M = draw_matrix(case["exercise"], replay(case["draws"]))
            self.assertEqual(M, case["matrix"], case["exercise"])
            rejected += len(case["draws"]) - 1
            for name, program in (("worked", worked), ("control", control), ("starter", starter)):
                answer = program(Fixed(M))["x"]
                self.assertEqual(answer, case[name]["answer"], (case["exercise"], name))
                self.assertEqual(score(M, answer) <= 4, case[name]["won"], (case["exercise"], name))
        self.assertEqual(rejected, 3)

    def test_matrices_have_the_planted_structure(self):
        for seed in range(6):
            for exercise in EXERCISES:
                M = draw_matrix(exercise, stream(seed))
                self.assertNotEqual(det(M), 0)
                self.assertTrue(all(v for row in M for v in row))
                pairs = [[a, b] for a in range(4) for b in range(a + 1, 4)]
                triples = [[a, b, c] for a in range(4) for b in range(a + 1, 4) for c in range(b + 1, 4)]
                sing2 = sum(1 for R in pairs for C in pairs if det(sub(M, R, C)) == 0)
                sing3 = sum(1 for R in triples for C in triples if det(sub(M, R, C)) == 0)
                if exercise == "two-by-two":
                    self.assertGreaterEqual(sing2, 1)
                elif exercise == "three-by-three":
                    self.assertEqual(sing2, 0)
                    self.assertGreaterEqual(sing3, 1)
                else:
                    self.assertEqual(sing2 + sing3, 0)

    def test_worked_control_and_starter_win_exactly_as_predicted(self):
        for exercise in EXERCISES:
            self.assertEqual(wins(exercise, WORKED), 4 * EXPECTED[exercise], exercise)
            self.assertEqual(wins(exercise, CONTROL), 4 * CONTROL_EXPECTED[exercise], exercise)
            self.assertEqual(wins(exercise, STARTER, range(2)), 0, exercise)

    def test_rules_and_sticky_failure(self):
        for bad in (1, [1], "x"):
            g = MdsGame("mds", stream(1))
            with self.assertRaisesRegex(GameError, re.escape(ARGS_MESSAGE)):
                g.matrix(bad)
            with self.assertRaisesRegex(GameError, re.escape(ARGS_MESSAGE)):
                g.matrix()
        with self.assertRaisesRegex(GameError, re.escape(FIRST_MESSAGE)):
            MdsGame("mds", stream(1)).finish({"x": [1, 0, 0, 0]})
        for answer in (None, 5, {"x": [0, 0, 0, 0]}, {"x": [1, 2, 3]}, {"x": [1, 2, 3, 256]}, {"x": [1.0, 0, 0, 0]}, {"x": [True, 0, 0, 0]}, {"y": [1, 0, 0, 0]}, {"x": [1, 0, 0, 0], "y": 1}):
            g = MdsGame("mds", stream(1))
            g.matrix()
            with self.assertRaisesRegex(GameError, re.escape(RETURN_MESSAGE), msg=repr(answer)):
                g.finish(answer)
        done = MdsGame("mds", stream(1))
        done.matrix()
        done.finish({"x": [1, 0, 0, 0]})
        with self.assertRaisesRegex(GameError, CLOSED_MESSAGE):
            done.matrix()
        with self.assertRaisesRegex(GameError, "Unknown construction"):
            MdsGame("aes", stream(1))
        with self.assertRaisesRegex(GameError, "invalid byte string"):
            MdsGame("mds", lambda n: b"\x00" * 3)
        with self.assertRaisesRegex(GameError, "No matrix accepted"):
            MdsGame("mds", lambda n: b"\x07" * n)
        self.assertIsNone(matrix_from_draw("mds", b"\x07" * DRAW_BYTES))

    def test_secrets_come_from_the_secrets_module(self):
        with mock.patch.object(game_module.secrets, "token_bytes", wraps=game_module.secrets.token_bytes) as source:
            MdsGame("mds")
        self.assertGreaterEqual(source.call_count, 1)
        for call in source.call_args_list:
            self.assertEqual(call.args, (DRAW_BYTES,))

    def test_oracle_offers_matrix_and_nothing_else(self):
        probe = (
            "def forge(oracle):\n"
            "    assert dir(oracle) == ['matrix'], dir(oracle)\n"
            "    assert repr(oracle) == '<oracle: matrix>', repr(oracle)\n"
            "    for name in ('_matrix', 'finish', '_closed', 'game', '__dict__', 'run'):\n"
            "        try:\n"
            "            getattr(oracle, name)\n"
            "        except AttributeError:\n"
            "            pass\n"
            "        else:\n"
            "            raise RuntimeError('the oracle has ' + name)\n"
            "    oracle.matrix()\n"
            "    return {'x': [1, 0, 0, 0]}\n"
        )
        self.assertFalse(play(probe, "mds")[0])

    def test_the_game_is_not_in_the_program_process(self):
        search = (
            "import gc, sys\n"
            "def is_game(value):\n"
            "    if type(value).__name__ == 'MdsGame':\n"
            "        return True\n"
            "    # The game's state: _matrix is a list of four lists of four ints. (Python 3.14 keeps a dict\n"
            "    # of interned names, '_matrix' -> '_matrix', which a test on the keys alone mistakes for the game.)\n"
            "    v = value.get('_matrix') if type(value) is dict else None\n"
            "    return type(v) is list and len(v) == 4 and all(type(r) is list and len(r) == 4 for r in v)\n"
            "def forge(oracle):\n"
            "    if any(is_game(value) for value in gc.get_objects()):\n"
            "        raise RuntimeError('found the game with gc')\n"
            "    frame = sys._getframe()\n"
            "    while frame is not None:\n"
            "        if any(is_game(value) for value in frame.f_locals.values()):\n"
            "            raise RuntimeError('found the game on the call stack')\n"
            "        frame = frame.f_back\n"
            "    oracle.matrix()\n"
            "    return {'x': [1, 0, 0, 0]}\n"
        )
        self.assertFalse(play(search, "mds")[0])
        namespace = {"__name__": "search"}
        exec(search, namespace)
        game = MdsGame("mds", stream(1))
        with self.assertRaisesRegex(RuntimeError, "found the game"):
            namespace["forge"](game)

    def test_reading_or_changing_the_game_is_an_error_not_a_win(self):
        for source, message in (
            ("def forge(oracle):\n    return oracle.secret\n", "The oracle has no method 'secret'. This game offers: matrix."),
            ("def forge(oracle):\n    oracle._looked = True\n    return {}\n", "The oracle is read-only."),
            ("def forge(oracle):\n    return oracle.finish({})\n", "The oracle has no method 'finish'. This game offers: matrix."),
        ):
            with self.assertRaisesRegex(run_game.GameStopped, re.escape(message), msg=source):
                play(source)

    def test_caught_misuse_still_ends_the_game(self):
        source = "def forge(oracle):\n    try:\n        oracle.matrix(1)\n    except Exception:\n        pass\n    return {'x': [1, 0, 0, 0]}\n"
        game = MdsGame("mds", stream(1))
        with self.assertRaisesRegex(GameError, re.escape(ARGS_MESSAGE)):
            run_game.play(source, "mds", game)
        with self.assertRaises(GameError):
            game.finish({"x": [1, 0, 0, 0]})

    def test_answers_travel_as_on_the_page(self):
        for answer, message in (("{'y': [1, 0, 0, 0]}", RETURN_MESSAGE), ("[1, 0, 0, 0]", RETURN_MESSAGE), ("{'x': [0, 0, 0, 0]}", RETURN_MESSAGE),
                                ("{'x': [1.5, 0, 0, 0]}", RETURN_MESSAGE), ("{'x': [256, 0, 0, 0]}", RETURN_MESSAGE), ("None", "without returning anything")):
            with self.assertRaisesRegex(GameError, re.escape(message), msg=answer):
                play(f"def forge(oracle):\n    oracle.matrix()\n    return {answer}\n")

    def test_async_programs_must_await(self):
        awaited = "async def forge(oracle):\n    M = await oracle.matrix()\n    return {'x': [1, 0, 0, 0]}\n"
        forgotten = "async def forge(oracle):\n    oracle.matrix()\n    return {'x': [1, 0, 0, 0]}\n"
        self.assertFalse(play(awaited)[0])
        with self.assertRaisesRegex(GameError, "Await every oracle.matrix call"):
            play(forgotten)

    def test_exit_is_an_error(self):
        with self.assertRaisesRegex(GameError, "exit"):
            play("def forge(oracle):\n    raise SystemExit(0)\n")
        with self.assertRaisesRegex(GameError, "ended its Python process"):
            play("import os\ndef forge(oracle):\n    os._exit(0)\n")

    def test_a_game_has_a_time_limit(self):
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        with self.assertRaisesRegex(GameError, "took longer than 0.5 seconds"):
            run_game.play("import time\ndef forge(oracle):\n    time.sleep(3)\n    return {}\n", "mds", MdsGame("mds", stream(1)), time_limit=0.5)

    def test_run_game_command(self):
        def command(*arguments):
            return subprocess.run([sys.executable, "run_game.py", *arguments], cwd=ROOT, capture_output=True, text=True, timeout=120)

        done = command("solutions/worked.py", "--exercise", "three-by-three", "--trials", "5")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("three-by-three: 5/5 matrices beaten", done.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text("def forge(oracle) -> dict:\n    return oracle.secret\n", encoding="utf-8")
            refused = command(str(cheat), "--exercise", "mds", "--trials", "5")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1: error: The oracle has no method 'secret'", refused.stdout)
        self.assertIn("gives no success rate", refused.stdout)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(run_game.main([str(ROOT / "starters" / "matrix.py"), "--trials", "3"]), 0)
        self.assertEqual(len([line for line in out.getvalue().splitlines() if line.startswith("game ")]), 3)


if __name__ == "__main__":
    unittest.main()
