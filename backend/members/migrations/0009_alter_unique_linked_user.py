# Generated for M2.2.3 - Update unique constraint to include is_active=True

from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):

    dependencies = [
        ("members", "0008_member_user"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="member",
            name="unique_linked_user_per_gym",
        ),
        migrations.AddConstraint(
            model_name="member",
            constraint=models.UniqueConstraint(
                condition=Q(user__isnull=False) & Q(is_active=True),
                fields=["gym", "user"],
                name="unique_linked_user_per_gym",
            ),
        ),
    ]