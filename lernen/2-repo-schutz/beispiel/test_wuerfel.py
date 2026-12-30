import unittest

from wuerfel import roll


class RollTest(unittest.TestCase):
    def test_result_is_within_range(self):
        for _ in range(100):
            self.assertIn(roll(6), range(1, 7))

    def test_one_sided_die_is_rejected(self):
        with self.assertRaises(ValueError):
            roll(1)


if __name__ == "__main__":
    unittest.main()
