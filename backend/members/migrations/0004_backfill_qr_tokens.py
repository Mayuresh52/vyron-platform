import secrets

from django.db import migrations
from django.db.models import Q


def give_tokens(apps, schema_editor):
    """Give every member that has no QR token a unique random one."""
    Member = apps.get_model("members", "Member")
    used = set(
        Member.objects.exclude(Q(qr_token__isnull=True) | Q(qr_token=""))
        .values_list("qr_token", flat=True)
    )
    todo = list(Member.objects.filter(Q(qr_token__isnull=True) | Q(qr_token="")))
    for start in range(0, len(todo), 200):
        batch = todo[start : start + 200]
        for member in batch:
            token = secrets.token_hex(12)
            while token in used:  # practically never happens, but costs nothing
                token = secrets.token_hex(12)
            used.add(token)
            member.qr_token = token
        Member.objects.bulk_update(batch, ["qr_token"])


class Migration(migrations.Migration):

    dependencies = [
        ("members", "0003_member_qr_token"),
    ]

    operations = [
        # Going backwards does nothing: the tokens can simply stay.
        migrations.RunPython(give_tokens, migrations.RunPython.noop),
    ]