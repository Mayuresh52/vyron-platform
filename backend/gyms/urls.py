from django.urls import path

from .views import GymRegistrationView

urlpatterns = [
    path("register-gym/", GymRegistrationView.as_view(), name="register-gym"),

]