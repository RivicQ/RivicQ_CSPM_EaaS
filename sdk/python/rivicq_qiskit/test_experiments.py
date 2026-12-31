import unittest

from .experiments import (
    aer_ready,
    bell_experiment,
    bernstein_vazirani_experiment,
    grover_experiment,
    qiskit_versions,
    run_all_experiments,
)


class ExperimentConfigTests(unittest.TestCase):
    def test_versions_shape(self):
        versions = qiskit_versions()
        self.assertIn("qiskit", versions)
        self.assertIn("qiskit_aer", versions)

    def test_invalid_inputs_raise(self):
        with self.assertRaises(ValueError):
            bernstein_vazirani_experiment(secret="10a")
        with self.assertRaises(ValueError):
            grover_experiment(n_qubits=1, target="1")
        with self.assertRaises(ValueError):
            grover_experiment(n_qubits=3, target="10")


@unittest.skipUnless(aer_ready(), "qiskit and qiskit-aer are not installed")
class AerExperimentTests(unittest.TestCase):
    def test_bell_correlation(self):
        result = bell_experiment(shots=512, seed=7)
        self.assertTrue(result["available"])
        self.assertTrue(result["passed"])
        self.assertEqual(set(result["counts"]), {"00", "11"})
        self.assertGreaterEqual(result["correlated_fraction"], 0.99)

    def test_bernstein_vazirani_recovers_secret(self):
        result = bernstein_vazirani_experiment(secret="1011", shots=512, seed=3)
        self.assertTrue(result["passed"])
        self.assertEqual(result["recovered"], "1011")

    def test_grover_amplifies_target(self):
        result = grover_experiment(n_qubits=3, target="101", shots=1024, seed=5)
        self.assertTrue(result["passed"])
        self.assertGreaterEqual(result["iterations"], 1)
        self.assertGreater(result["success_probability"], 0.9)
        self.assertGreater(
            result["success_probability"], result["classical_random_baseline"]
        )

    def test_run_all_experiments(self):
        result = run_all_experiments(shots=256, seed=1)
        self.assertTrue(result["all_passed"])
        self.assertIn("Not IBM Quantum hardware", result["note"])
        self.assertEqual(len(result["results"]), 3)
        self.assertEqual(result["versions"]["qiskit"], qiskit_versions()["qiskit"])


if __name__ == "__main__":
    unittest.main()
