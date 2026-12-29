import os
import unittest

from test_backup_restore import MODULE


@unittest.skipUnless(os.environ.get("FIRESTORE_EMULATOR_HOST"), "Firestore Emulator no está activo")
class FirestoreRestoreRoundTripTests(unittest.TestCase):
    def test_restores_root_and_subcollection_documents(self):
        class NoAuth:
            def token(self):
                return ""

        project = "torito-restore-test"
        firestore = MODULE.FirestoreREST(project, NoAuth())
        root_name = f"projects/{project}/databases/(default)/documents/backup_restore_test/root"
        child_name = root_name + "/items/item-1"
        original_root = {
            "name": root_name,
            "fields": {"estado": {"stringValue": "antes"}, "revision": {"integerValue": "1"}}
        }
        original_child = {
            "name": child_name,
            "fields": {"nombre": {"stringValue": "registro original"}}
        }

        firestore.request(firestore.root + ":commit", {
            "writes": [{"update": original_root}, {"update": original_child}]
        })
        firestore.request(firestore.root + ":commit", {
            "writes": [{"update": {
                "name": root_name,
                "fields": {"estado": {"stringValue": "modificado"}, "revision": {"integerValue": "2"}}
            }}]
        })

        # Misma operación de escritura que usa restore: reponer el documento del backup.
        firestore.request(firestore.root + ":commit", {
            "writes": [{"update": original_root}, {"update": original_child}]
        })
        restored_root = firestore.request(firestore.root + "/backup_restore_test/root")
        restored_child = firestore.request(firestore.root + "/backup_restore_test/root/items/item-1")
        self.assertEqual(restored_root["fields"]["estado"]["stringValue"], "antes")
        self.assertEqual(restored_root["fields"]["revision"]["integerValue"], "1")
        self.assertEqual(restored_child["fields"]["nombre"]["stringValue"], "registro original")

    def test_walk_finds_subcollection_under_missing_parent(self):
        class NoAuth:
            def token(self):
                return ""

        project = "torito-walk-test"
        firestore = MODULE.FirestoreREST(project, NoAuth())
        parent_name = f"projects/{project}/databases/(default)/documents/backup_walk_test/parent"
        child_name = parent_name + "/items/child-1"
        firestore.request(firestore.root + ":commit", {
            "writes": [
                {"update": {"name": parent_name, "fields": {"marker": {"stringValue": "parent"}}}},
                {"update": {"name": child_name, "fields": {"value": {"stringValue": "retained"}}}}
            ]
        })
        firestore.request(firestore.root + ":commit", {"writes": [{"delete": parent_name}]})
        firestore.read_time = ""
        found = [(path, document["name"]) for path, document in firestore.walk()]
        self.assertIn(("backup_walk_test/parent/items", child_name), found)
        self.assertNotIn(("backup_walk_test", parent_name), found)


if __name__ == "__main__":
    unittest.main()
