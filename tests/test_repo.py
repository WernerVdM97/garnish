"""What holds the repo together outside the mod: manifests, links, the workflow and the docs."""
import json
import os
import re
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Markdown targets, then HTML src and href
LINKS = (re.compile(r"\]\(([^)\s]+)\)"), re.compile(r'(?:src|href)="([^"]+)"'))


def read(*parts):
  with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
    return f.read()


class ManifestTest(unittest.TestCase):
  def test_plugin_and_marketplace_agree(self):
    plugin = json.loads(read(".claude-plugin", "plugin.json"))
    (entry,) = json.loads(read(".claude-plugin", "marketplace.json"))["plugins"]
    self.assertEqual((entry["name"], entry["version"]), (plugin["name"], plugin["version"]))

  def test_the_minimum_version_is_the_same_everywhere(self):
    engines = json.loads(read(".claude-plugin", "plugin.json"))["engines"]["claude-code"]
    least = re.fullmatch(r">=(\d+\.\d+\.\d+)", engines).group(1)
    readme = read("README.md")
    self.assertEqual(re.findall(r"Claude Code (\S+) or (?:later|newer)", readme), [least, least])
    self.assertEqual(re.findall(r"claude%20code-([\d.]+)%2B", readme), [least])
    self.assertEqual(re.findall(r"Claude Code (\S+) or newer", read("docs", "usage.md")), [least])


class LinkTest(unittest.TestCase):
  def test_every_relative_link_and_image_resolves(self):
    docs = ["README.md"] + ["docs/" + n for n in sorted(os.listdir(os.path.join(ROOT, "docs"))) if n.endswith(".md")]
    for doc in docs:
      text = read(doc)
      for target in (t for link in LINKS for t in link.findall(text)):
        if re.match(r"[a-z]+://|#|mailto:", target):
          continue
        path = os.path.normpath(os.path.join(ROOT, os.path.dirname(doc), target.split("#")[0]))
        with self.subTest(doc=doc, link=target):
          self.assertTrue(os.path.exists(path), path)


class WorkflowTest(unittest.TestCase):
  def test_the_workflow_covers_both_platforms_and_every_check(self):
    text = read(".github", "workflows", "test.yml")
    for line in ("os: [macos-latest, ubuntu-latest]", "claude plugin validate .", "claude plugin test .",
                 "python3 -m unittest discover -s tests"):
      self.assertIn(line, text)


class SnippetTest(unittest.TestCase):
  def test_every_default_has_text_and_is_named_in_the_readme(self):
    names = [n for n in os.listdir(os.path.join(ROOT, "snippets")) if n.endswith(".md")]
    self.assertTrue(names)
    readme = read("README.md")
    for name in names:
      with self.subTest(snippet=name):
        self.assertTrue(read("snippets", name).strip())
        self.assertIn("`%s`" % name[:-3], readme)


class StyleTest(unittest.TestCase):
  def test_no_em_dash_in_any_text_file(self):
    # untracked files too, so a new file is checked before its first commit
    out = subprocess.check_output(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], cwd=ROOT)
    for name in filter(None, out.decode("utf-8").split("\0")):
      path = os.path.join(ROOT, name)
      if not os.path.isfile(path):
        continue
      with open(path, "rb") as f:
        data = f.read()
      if b"\0" in data:
        continue
      with self.subTest(file=name):
        self.assertNotIn("\u2014", data.decode("utf-8"))


if __name__ == "__main__":
  unittest.main()
