import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import translate_feed as tf  # noqa: E402


def item(i, date="2026-12-01", **kw):
    return {"id": i, "date": date, "headline": f"H{i}", "summary": f"S{i}", "takeaway": "", **kw}


class PendingTests(unittest.TestCase):
    def test_skips_done_and_orders_newest_first(self):
        news = [item("a", "2026-01-01"), item("b", "2026-03-01"), item("c", "2026-02-01")]
        todo = tf.pending_news(news, {"c": {}})
        self.assertEqual([i["id"] for i in todo], ["b", "a"])


class CleanTests(unittest.TestCase):
    def test_empty_source_field_stays_empty(self):
        out = tf.clean({"headline": "x", "summary": "y", "takeaway": "invented"}, tf.NEWS_LIMITS, item("a"))
        self.assertEqual(out["takeaway"], "")

    def test_missing_translation_rejected(self):
        self.assertIsNone(tf.clean({"headline": "x", "summary": ""}, tf.NEWS_LIMITS, item("a")))

    def test_truncates(self):
        out = tf.clean({"headline": "h" * 999, "summary": "s", "takeaway": ""}, tf.NEWS_LIMITS, item("a"))
        self.assertEqual(len(out["headline"]), tf.NEWS_LIMITS["headline"])


class BatchTests(unittest.TestCase):
    def test_drops_hallucinated_ids_and_bad_entries(self):
        model_out = {"items": [
            {"id": "a", "headline": "BA", "summary": "SA", "takeaway": ""},
            {"id": "zzz", "headline": "x", "summary": "y", "takeaway": ""},
            {"id": "b", "headline": "BB", "summary": "", "takeaway": ""},
        ]}
        with mock.patch.object(tf, "call_gemini", return_value=model_out):
            res = tf.translate_batch("k", "m", [item("a"), item("b")], list(tf.NEWS_LIMITS), tf.NEWS_LIMITS,
                                     ("headline", "summary", "takeaway"))
        self.assertEqual(list(res), ["a"])
        self.assertEqual(res["a"]["headline"], "BA")

    def test_failed_batch_is_counted_not_raised(self):
        with mock.patch.object(tf, "call_gemini", side_effect=RuntimeError("boom")):
            out, failed = tf.run_batches("k", "m", [item("a")], list(tf.NEWS_LIMITS), tf.NEWS_LIMITS,
                                         ("headline", "summary", "takeaway"))
        self.assertEqual((out, failed), ({}, 1))


if __name__ == "__main__":
    unittest.main()
