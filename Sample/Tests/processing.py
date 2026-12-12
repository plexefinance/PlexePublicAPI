from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Python"))
from quickstart import ApiRequest, SampleError, create_request


class ProcessingTest(unittest.TestCase):
    def test_processing(self):
        app = "11111111-1111-4111-8111-111111111111"
        key = "22222222-2222-4222-8222-222222222222"
        for args in ([app], [app, "bad"], ["bad", key]):
            with self.assertRaises(SampleError):
                create_request("process-application", args)
        for _ in range(2):
            self.assertEqual(create_request("process-application", [app, key]),
                             ApiRequest("POST", "/api/Application/process-application/" + app, {"requestId": key}))


if __name__ == "__main__":
    unittest.main()
