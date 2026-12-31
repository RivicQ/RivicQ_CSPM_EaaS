import unittest

from .agility import assess_agility, validate_cbom


class AgilityTests(unittest.TestCase):
    def test_waves_cover_shor_broken_grover_and_pqc(self):
        plan = assess_agility(
            [
                {"algorithm": "RSA-2048", "key_length": 2048},
                {"algorithm": "MD5"},
                {"algorithm": "AES-128", "key_length": 128},
                {"algorithm": "AES-256", "key_length": 256},
                {"algorithm": "ML-KEM-768"},
                {"algorithm": "MYSTERY-CIPHER"},
                {"algorithm": "RSA-2048", "key_length": 2048},
            ]
        )
        summary = plan["summary"]
        self.assertEqual(summary["unique_algorithms"], 6)
        self.assertEqual(summary["shor_vulnerable"], 1)
        self.assertEqual(summary["broken_classical"], 1)
        self.assertEqual(summary["grover_marginal"], 1)
        self.assertEqual(summary["pqc_ready"], 1)
        self.assertEqual(summary["quantum_safe"], 2)
        self.assertEqual(summary["unclassified"], 1)
        waves = {w["wave"] for w in plan["waves"]}
        self.assertTrue({0, 1, 2, 3, 4}.issubset(waves))
        self.assertIn("planning aid", plan["note"])
        self.assertTrue(plan["dependencies"])

    def test_agility_score_is_bounded(self):
        plan = assess_agility([{"algorithm": "ML-KEM-768"}])
        self.assertEqual(plan["agility_score"], 100)
        plan = assess_agility([{"algorithm": "RSA-2048", "key_length": 2048}])
        self.assertEqual(plan["agility_score"], 0)


class CBOMValidationTests(unittest.TestCase):
    def test_valid_cbom_summary(self):
        payload = {
            "bomFormat": "CycloneDX",
            "specVersion": "1.6",
            "components": [
                {
                    "type": "cryptographic-asset",
                    "name": "RSA-2048",
                    "cryptoProperties": {
                        "assetType": "algorithm",
                        "algorithmProperties": {"algorithm": "RSA"},
                    },
                },
                {
                    "type": "cryptographic-asset",
                    "name": "ML-KEM-768",
                    "cryptoProperties": {
                        "assetType": "algorithm",
                        "algorithmProperties": {"algorithm": "ML-KEM"},
                    },
                },
            ],
        }
        result = validate_cbom(payload)
        self.assertTrue(result["valid"])
        self.assertEqual(result["summary"]["components"], 2)
        self.assertEqual(result["summary"]["crypto_components"], 2)
        self.assertEqual(result["summary"]["quantum_vulnerable"], 1)
        self.assertEqual(result["summary"]["pqc_ready"], 1)

    def test_invalid_envelope_reports_errors(self):
        result = validate_cbom({"bomFormat": "SPDX", "components": "nope"})
        self.assertFalse(result["valid"])
        self.assertGreaterEqual(len(result["errors"]), 3)

    def test_missing_crypto_properties_is_warning(self):
        result = validate_cbom(
            {"bomFormat": "CycloneDX", "specVersion": "1.6", "components": [{"name": "x"}]}
        )
        self.assertTrue(result["valid"])
        self.assertEqual(len(result["warnings"]), 1)


if __name__ == "__main__":
    unittest.main()
