import Workouts from "./pages/Workouts";
import Explore from "./pages/Explore";
import FacilityDetail from "./pages/FacilityDetail";
import MemberPortal from "./pages/MemberPortal";
import AcceptInvitation from "./pages/AcceptInvitation";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./AuthContext";
import CheckIn from "./pages/CheckIn";
import Import from "./pages/Import";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import MemberDetail from "./pages/MemberDetail";
import Members from "./pages/Members";
import NewMember from "./pages/NewMember";
import Plans from "./pages/Plans";
import Register from "./pages/Register";
import Staff from "./pages/Staff";
import MemberList from "./pages/MemberList";
import PlanDetail from "./pages/PlanDetail";
import Payments from "./pages/Payments";
import Receipt from "./pages/Receipt";
import MemberPass from "./pages/MemberPass";
import Settings from "./pages/Settings";
import Rewards from "./pages/Rewards";
import Statistics from "./pages/Statistics";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ChangePassword from "./pages/ChangePassword";
import LandingPage from "./pages/LandingPage";
import FeedbackPage from "./pages/FeedbackPage";

const FRONT_DESK = ["owner", "receptionist"];
const MEMBER_READ = ["owner", "receptionist", "trainer"];

function RequireAuth({ children }) {
  const { session, loading } = useAuth();

  if (loading) return <p className="p-8 text-slate-400">Loading...</p>;
  if (!session || !session.gym) return <Navigate to="/login" replace />;

  return children;
}

function RequireUser({ children }) {
  const { session, loading } = useAuth();

  if (loading) return <p className="p-8 text-slate-400">Loading...</p>;
  if (!session) return <Navigate to="/login" replace />;

  return children;
}

function HomeGate() {
  const { session, loading } = useAuth();

  if (loading) return <p className="p-8 text-slate-400">Loading...</p>;
  if (!session || !session.gym) return <LandingPage />;

  return <Layout />;
}

function RequireRole({ roles, children }) {
  const { session } = useAuth();

  if (!session || !roles.includes(session.role)) {
    return <p className="text-slate-400">You do not have access to this page.</p>;
  }

  return children;
}

function FrontDesk({ children }) {
  return <RequireRole roles={FRONT_DESK}>{children}</RequireRole>;
}

function MemberRead({ children }) {
  return <RequireRole roles={MEMBER_READ}>{children}</RequireRole>;
}

function OwnerOnly({ children }) {
  return <RequireRole roles={["owner"]}>{children}</RequireRole>;
}

function RequirePerm({ perms, children }) {
  const { can } = useAuth();

  if (!can(...perms)) {
    return <p className="text-slate-400">You do not have access to this page.</p>;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/feedback" element={<FeedbackPage />} />
      <Route path="/explore" element={<Explore />} />
      <Route path="/explore/:slug" element={<FacilityDetail />} />
      <Route path="/register" element={<Register />} />
      <Route path="/receipt/:token" element={<Receipt />} />
      <Route path="/m/:token" element={<MemberPass />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        path="/portal"
        element={
          <RequireUser>
            <MemberPortal />
          </RequireUser>
        }
      />

      <Route path="/staff/accept-invitation" element={<AcceptInvitation />} />

      {/* Public root shows VYRON Landing Page; authenticated root renders Layout + Dashboard */}
      <Route element={<HomeGate />}>
        <Route path="/" element={<Dashboard />} />
      </Route>

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/change-password" element={<ChangePassword />} />
        <Route
          path="/statistics"
          element={
            <RequirePerm perms={["view_revenue"]}>
              <Statistics />
            </RequirePerm>
          }
        />

        <Route
          path="/checkin"
          element={
            <RequirePerm perms={["check_in"]}>
              <CheckIn />
            </RequirePerm>
          }
        />

        <Route
          path="/members"
          element={
            <MemberRead>
              <Members />
            </MemberRead>
          }
        />

        <Route
          path="/members/new"
          element={
            <RequirePerm perms={["add_members"]}>
              <NewMember />
            </RequirePerm>
          }
        />

        <Route
          path="/members/:id"
          element={
            <MemberRead>
              <MemberDetail />
            </MemberRead>
          }
        />

        <Route
          path="/plans"
          element={
            <RequirePerm perms={["manage_plans", "add_members", "collect_payments"]}>
              <Plans />
            </RequirePerm>
          }
        />
        <Route
          path="/plans/:id"
          element={
            <RequirePerm perms={["manage_plans", "add_members", "collect_payments"]}>
              <PlanDetail />
            </RequirePerm>
          }
        />
        <Route
          path="/payments"
          element={
            <RequirePerm perms={["view_payments"]}>
              <Payments />
            </RequirePerm>
          }
        />
        <Route
          path="/lists/:group"
          element={
            <FrontDesk>
              <MemberList />
            </FrontDesk>
          }
        />
        <Route
          path="/workouts"
          element={
            <MemberRead>
              <Workouts />
            </MemberRead>
          }
        />

        <Route
          path="/import"
          element={
            <OwnerOnly>
              <Import />
            </OwnerOnly>
          }
        />

        <Route
          path="/rewards"
          element={
            <OwnerOnly>
              <Rewards />
            </OwnerOnly>
          }
        />

        <Route
          path="/staff"
          element={
            <OwnerOnly>
              <Staff />
            </OwnerOnly>
          }
        />

        <Route
          path="/settings"
          element={
            <OwnerOnly>
              <Settings />
            </OwnerOnly>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}