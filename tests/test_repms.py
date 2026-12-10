"""Unit tests for the REPMS Python backend."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from repms.db import Database
from repms.security import hash_password, verify_password


class TestRepmsBackend(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmp.name) / "test_repms.db"
        self.db = Database(self.db_path)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_salted_sha256_hashing(self) -> None:
        salt, digest = hash_password("Agent@123")
        self.assertEqual(len(salt), 32)
        self.assertEqual(len(digest), 64)
        self.assertTrue(verify_password("Agent@123", salt, digest))
        self.assertFalse(verify_password("WrongPass", salt, digest))

    def test_seed_data_counts(self) -> None:
        self.assertEqual(len(self.db.get_table("properties")), 6)
        self.assertEqual(len(self.db.get_table("photos")), 7)
        self.assertEqual(len(self.db.get_table("owners")), 3)
        self.assertEqual(len(self.db.get_table("inquiries")), 2)
        self.assertEqual(len(self.db.get_table("visits")), 2)

    def test_demo_authentication_and_role_isolation(self) -> None:
        bad_role = self.db.authenticate_user("agent@commandercity.pk", "Agent@123", "buyer")
        self.assertFalse(bad_role["ok"])

        good = self.db.authenticate_user("agent@commandercity.pk", "Agent@123", "agent")
        self.assertTrue(good["ok"])
        session = self.db.get_session(good["token"])
        self.assertIsNotNone(session)
        self.assertEqual(session["role"], "agent")

    def test_register_owner_creates_owner_profile(self) -> None:
        res = self.db.register_user(
            role="owner",
            name="Zainab Ali",
            email="zainab@example.com",
            phone="0300-9998887",
            city="Lahore",
            address="DHA Phase 6",
            password="Password123",
        )
        self.assertTrue(res["ok"])
        owner_id = res["session"]["owner_id"]
        self.assertTrue(owner_id.startswith("own_"))
        owner = self.db.find_by_id("owners", owner_id)
        self.assertIsNotNone(owner)
        self.assertEqual(owner["name"], "Zainab Ali")

    def test_property_delete_cascades(self) -> None:
        deleted = self.db.delete_row("properties", "prop_1")
        self.assertTrue(deleted)
        self.assertIsNone(self.db.find_by_id("properties", "prop_1"))
        remaining_photos = [p for p in self.db.get_table("photos") if p["property_id"] == "prop_1"]
        remaining_inq = [i for i in self.db.get_table("inquiries") if i["property_id"] == "prop_1"]
        remaining_vis = [v for v in self.db.get_table("visits") if v["property_id"] == "prop_1"]
        self.assertEqual(remaining_photos, [])
        self.assertEqual(remaining_inq, [])
        self.assertEqual(remaining_vis, [])

    def test_filtered_properties_and_detail(self) -> None:
        res = self.db.get_filtered_properties({"city": "Lahore", "sort": "price_asc"})
        self.assertEqual(res["total"], 6)
        self.assertEqual(res["count"], 2)
        self.assertLessEqual(res["properties"][0]["price"], res["properties"][1]["price"])

        detail = self.db.get_property_detail("prop_1")
        self.assertIsNotNone(detail)
        self.assertEqual(detail["property"]["city"], "Lahore")
        self.assertEqual(len(detail["photos"]), 2)
        self.assertEqual(detail["owner"]["name"], "Tariq Mahmood")

    def test_public_inquiry_visit_consultation_and_report(self) -> None:
        inq = self.db.create_public_inquiry(
            {
                "property_id": "prop_2",
                "buyer_name": "Omar Siddiq",
                "buyer_phone": "0301-1112223",
                "message": "Please share floor plan.",
            },
            session=None,
        )
        self.assertTrue(inq["ok"])

        vis = self.db.create_public_visit(
            {
                "property_id": "prop_2",
                "visitor_name": "Omar Siddiq",
                "visitor_phone": "0301-1112223",
                "visit_date": "2026-12-20",
                "visit_time": "16:00",
            },
            session=None,
        )
        self.assertTrue(vis["ok"])

        con = self.db.create_consultation(
            {
                "full_name": "Hina Raza",
                "phone": "0333-2221110",
                "city": "Islamabad",
                "service_type": "Property Valuation",
                "message": "Need appraisal for Sector E-11 plot.",
            }
        )
        self.assertTrue(con["ok"])

        report = self.db.get_report_data(None)
        self.assertEqual(report["summary"]["total_properties"], 6)
        self.assertGreater(len(report["by_city"]), 0)
        directory = self.db.get_public_directory_summary()
        self.assertGreaterEqual(len(directory["agents"]), 1)
        self.assertEqual(directory["consultation_count"], 3)

    def test_invalid_numeric_inputs_and_missing_records(self) -> None:
        row = self.db.insert_row(
            "properties",
            "prop",
            {
                "title": "Test Safe Coercion",
                "city": "Lahore",
                "address": "Test Street",
                "price": "not-a-number",
                "size_sqft": -50,
                "bedrooms": "abc",
                "type": "House",
                "status": "Available",
            },
        )
        self.assertEqual(row["price"], 0.0)
        self.assertEqual(row["size_sqft"], 0.0)
        self.assertEqual(row["bedrooms"], 0)
        self.assertIsNone(self.db.get_property_detail("nonexistent_id"))
        self.assertFalse(self.db.delete_row("properties", "nonexistent_id"))


if __name__ == "__main__":
    unittest.main()
