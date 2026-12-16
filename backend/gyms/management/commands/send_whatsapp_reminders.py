from django.core.management.base import BaseCommand

from gyms.models import Gym
from gyms.wa_auto import dry_run_expired


class Command(BaseCommand):
    help = "Automatic WhatsApp: list the 'plan expired' messages that WOULD be sent (dry run)."

    def handle(self, *args, **options):
        gyms = Gym.objects.filter(is_active=True, auto_wa_enabled=True, auto_wa_expired=True)
        if not gyms.exists():
            self.stdout.write("No gym has automatic WhatsApp and 'Plan expired' switched on.")
            return
        for gym in gyms:
            result = dry_run_expired(gym)
            self.stdout.write(
                f"\n{gym.name}: {len(result['new'])} new, {result['already']} already logged, "
                f"{result['no_phone']} skipped (no valid phone)"
            )
            for log in result["new"]:
                self.stdout.write(f"  WOULD SEND to {log.phone}: {log.text}")
        self.stdout.write("\nDry run only. Nothing was sent.")