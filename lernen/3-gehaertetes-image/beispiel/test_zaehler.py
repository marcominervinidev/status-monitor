import tempfile
import unittest

import zaehler


class ReadPasswordTest(unittest.TestCase):
    def test_line_break_at_the_end_is_ignored(self):
        with tempfile.NamedTemporaryFile("w", suffix=".txt") as file:
            file.write("nur-zur-uebung\n")
            file.flush()
            self.assertEqual(zaehler.read_password(file.name), "nur-zur-uebung")

    def test_without_file_there_is_no_password(self):
        self.assertIsNone(zaehler.read_password(None))


if __name__ == "__main__":
    unittest.main()
