"""Tests of what the readers of the boards share, on listings made up here; no board is called.

Run with `python3 -m unittest discover -s script -p "test_*.py"`.
"""
import unittest

import sources


def listing_fields(**fields):
    values = dict(
        source="Test board", source_id="tb", listing_id="1", title="Senior Frontend Developer", company="Netguru",
        work_mode="remote", cities=[], seniorities=["Senior"], salary_from=None, salary_text="", url="https://example.com/1",
        detail_ref="1", musts=[],
    )
    values.update(fields)
    return values


class RoleShape(unittest.TestCase):
    def test_a_list_of_a_role_keeps_only_its_texts(self):
        role = sources.build_role(**listing_fields(seniorities=[None], cities=["Kraków", "", None], musts=["React", None, " "]))
        self.assertEqual((role["seniorities"], role["cities"], role["musts"]), ([], ["Kraków"], ["React"]))
        self.assertEqual(sources.build_role(**listing_fields(salary_text=None))["contracts"], [])

    def test_a_listing_without_an_id_a_title_a_company_or_a_link_is_malformed(self):
        for field in ("listing_id", "title", "company", "url"):
            for value in (None, "", "  "):
                with self.assertRaises(ValueError, msg=f"{field}={value!r}"):
                    sources.build_role(**listing_fields(**{field: value}))
        self.assertEqual(sources.build_role(**listing_fields(listing_id=0))["id"], "tb:0")

    def test_a_malformed_listing_is_counted_and_the_others_are_kept(self):
        rows = [listing_fields(), listing_fields(listing_id="2", url=None), listing_fields(listing_id="3", company=None)]
        roles, notes = sources.rows_to_roles(rows, lambda row: sources.build_role(**row))
        self.assertEqual([role["id"] for role in roles], ["tb:1"])
        self.assertEqual(notes, ["2 malformed listing(s) could not be read"])


if __name__ == "__main__":
    unittest.main()
