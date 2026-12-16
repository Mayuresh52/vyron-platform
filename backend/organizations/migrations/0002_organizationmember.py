# Generated for M2.2.1 - OrganizationMember model

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="OrganizationMember",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("role", models.CharField(help_text="Role of the user within this organization", max_length=20, choices=[("owner", "Owner"), ("admin", "Admin"), ("receptionist", "Receptionist"), ("trainer", "Trainer"), ("coach", "Coach"), ("member", "Member"), ("consumer", "Consumer")])),
                ("is_active", models.BooleanField(default=True)),
                ("joined_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="memberships", to="organizations.organization")),
                ("default_location", models.ForeignKey(blank=True, help_text="Location the user defaults to (e.g., their home gym)", null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="default_members", to="organizations.location")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="organization_memberships", to=settings.AUTH_USER_MODEL)),
            ],
            options={"verbose_name": "Organization Member", "verbose_name_plural": "Organization Members", "ordering": ["-joined_at"]},
        ),
        migrations.AddConstraint(
            model_name="organizationmember",
            constraint=models.UniqueConstraint(fields=["organization", "user"], name="unique_user_per_organization"),
        ),
        migrations.AddIndex(
            model_name="organizationmember",
            index=models.Index(fields=["user", "is_active"], name="orgmember_user_active_idx"),
        ),
        migrations.AddIndex(
            model_name="organizationmember",
            index=models.Index(fields=["organization", "role", "is_active"], name="orgmember_org_role_active_idx"),
        ),
    ]