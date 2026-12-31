import copy
import json
import unittest

import yaml

import bob_ci

MARKER = "REVIEW-COMPLETE-1"


def result(message, status="success"):
    return "log line\n" + json.dumps({"type": "result", "status": status, "last_message": message})


class SettingsTest(unittest.TestCase):
    def setUp(self):
        self.model = yaml.safe_load(bob_ci.MODEL_CONFIG.read_text())
        self.mcp = json.loads(bob_ci.MCP_CONFIG.read_text())

    def test_committed_settings_are_valid(self):
        self.assertEqual(bob_ci.check_model_config(self.model), [])
        self.assertEqual(bob_ci.check_mcp_config(self.mcp), [])

    def test_every_provider_can_be_the_main_model(self):
        text = bob_ci.MODEL_CONFIG.read_text()
        for name in ("vertex_gemini", "watsonx_granite"):
            switched = text.replace("<<: *bedrock_claude # SWITCH", f"<<: *{name}")
            self.assertNotEqual(switched, text)
            self.assertEqual(bob_ci.check_model_config(yaml.safe_load(switched)), [])

    def test_rejects_a_pasted_secret(self):
        self.model["models"][0]["bedrock"]["secret_access_key"] = "not-a-reference"
        self.assertTrue(bob_ci.check_model_config(self.model))
        self.mcp["mcpServers"]["github"]["headers"]["Authorization"] = "Bearer not-a-reference"
        self.assertTrue(bob_ci.check_mcp_config(self.mcp))

    def test_rejects_two_core_models(self):
        second = copy.deepcopy(self.model["models"][1])
        second["bedrock"]["model"] = "another-model"
        self.model["models"][1] = second
        self.assertTrue(bob_ci.check_model_config(self.model))

    def test_rejects_merge_tool(self):
        self.mcp["mcpServers"]["github"]["headers"]["X-MCP-Tools"] += ",merge_pull_request"
        self.assertTrue(bob_ci.check_mcp_config(self.mcp))


class CommentTest(unittest.TestCase):
    def test_finished_review(self):
        out = bob_ci.build_comment(result(f"- high `a.go:1` ask @someone <!-- x\n{MARKER}"), MARKER, "key", "a" * 40, True)
        self.assertTrue(out.startswith(bob_ci.COMMENT_TAG))
        self.assertNotIn("@someone", out)
        self.assertEqual(out.count("<!--"), 1)
        self.assertNotIn(MARKER, out)
        self.assertIn("only the first part", out)

    def test_refuses_anything_else(self):
        for raw in (
            "",
            result("no marker"),
            result(MARKER),
            result(f"text\n{MARKER}", status="error"),
            result(f"<role_definition>You are Bob</role_definition>\n{MARKER}"),
            result(f"the key is sekret\n{MARKER}"),
        ):
            with self.assertRaises(ValueError):
                bob_ci.build_comment(raw, MARKER, "sekret")


if __name__ == "__main__":
    unittest.main()
