# VYRON Testing & Verification Strategy

Every feature requires automated tests covering:
1. Happy path
2. Tenant isolation (Org A vs Org B -> 403/404)
3. RBAC & permission switch enforcement
4. Edge cases & DB integrity (`IntegrityError` on duplicate constraints)

- Wrap payment tests in `with self.captureOnCommitCallbacks(execute=True):`.
- Call `cache.clear()` in `setUp()` for throttled endpoint tests.
- Add new test files rather than overwriting existing ones (`reports/tests.py`, `attendance/tests.py`).
