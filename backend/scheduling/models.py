from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class SessionSlot(models.Model):
    """A single session/training slot that can be booked by members."""

    class SlotType(models.TextChoices):
        CLASS = "CLASS", "Group Class"
        BATCH = "BATCH", "Training Batch"
        TURF = "TURF", "Turf / Court Slot"
        PT = "PT", "Personal Training"

    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.CASCADE,
        related_name="session_slots",
    )
    sport = models.ForeignKey(
        "sports.Sport",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="session_slots",
    )
    title = models.CharField(max_length=120)
    slot_type = models.CharField(
        max_length=20,
        choices=SlotType.choices,
        default="CLASS",
    )
    coach_name = models.CharField(max_length=100, blank=True, default="")
    start_time = models.DateTimeField(db_index=True)
    end_time = models.DateTimeField()
    capacity = models.PositiveIntegerField(default=20)
    booked_count = models.PositiveIntegerField(default=0)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
        help_text="0 = included in active membership",
    )
    free_for_members = models.BooleanField(
        default=True,
        help_text="If True, active members of this gym book for free (price waived).",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["start_time"]
        indexes = [
            models.Index(fields=["gym", "start_time", "is_active"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_time__gt=models.F("start_time")),
                name="end_time_greater_than_start_time",
            ),
        ]

    @property
    def spots_left(self):
        return max(0, self.capacity - self.booked_count)

    def __str__(self):
        return f"{self.title} ({self.gym.name}) - {self.start_time}"


class SlotBooking(models.Model):
    """A reservation of a SessionSlot by a user (via Member profile)."""

    class Status(models.TextChoices):
        CONFIRMED = "CONFIRMED", "Confirmed"
        WAITLISTED = "WAITLISTED", "Waitlisted"
        CANCELLED = "CANCELLED", "Cancelled"
        ATTENDED = "ATTENDED", "Attended"

    slot = models.ForeignKey(
        "scheduling.SessionSlot",
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="slot_bookings",
    )
    member = models.ForeignKey(
        "members.Member",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="slot_bookings",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default="CONFIRMED",
        db_index=True,
    )
    booked_at = models.DateTimeField(auto_now_add=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["booked_at"]
        indexes = [
            models.Index(fields=["user", "status"], name="sched_book_user_status_idx"),
            models.Index(fields=["slot", "status", "booked_at"], name="sched_book_slot_stat_dt_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["slot", "user"],
                condition=models.Q(status__in=["CONFIRMED", "WAITLISTED"]),
                name="unique_active_booking_per_slot_user",
            ),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.slot.title} ({self.status})"