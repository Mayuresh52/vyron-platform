# VYRON Coding Standards & Guardrails

- Keep business logic in `services.py` or serializers; keep views thin.
- Wrap financial, booking, and loyalty mutations in `transaction.atomic()`.
- Use `models.PROTECT` on business foreign keys (`Gym`, `Organization`, `Resource`).
- Use `DecimalField(max_digits=10, decimal_places=2)` for money; never floats.
- Use business-local dates (`gym_today`), never raw `date.today()`.
- Never trust client-supplied `gym_id` or `organization_id` to resolve tenant scope.
