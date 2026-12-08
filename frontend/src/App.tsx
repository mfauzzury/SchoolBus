import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthLayout } from '@/layouts/AuthLayout'
import { OperatorLayout } from '@/layouts/OperatorLayout'
import { SettingsLayout } from '@/layouts/SettingsLayout'
import { MarketingLayout } from '@/layouts/MarketingLayout'
import { ParentLayout } from '@/layouts/ParentLayout'
import { SaasAdminLayout } from '@/layouts/SaasAdminLayout'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { BrandHead } from '@/hooks/useBrand'
import { RouteSeo } from '@/components/RouteSeo'
import { LocaleByUrl } from '@/components/LocaleByUrl'
import { FEATURES } from '@/lib/features'
import { Landing } from '@/pages/Landing'
import { Operators } from '@/pages/Operators'
import { About } from '@/pages/About'
import { Contact } from '@/pages/Contact'
import { Terms } from '@/pages/Terms'
import { Privacy } from '@/pages/Privacy'
import { Login } from '@/pages/Login'
import { ForgotPassword } from '@/pages/ForgotPassword'
import { ResetPassword } from '@/pages/ResetPassword'
import { Register } from '@/pages/Register'
import { OperatorSignup } from '@/pages/OperatorSignup'
import { OperatorDashboard } from '@/pages/operator/Dashboard'
import { OperatorLive } from '@/pages/operator/Live'
import { Buses } from '@/pages/operator/Buses'
import { Staff } from '@/pages/operator/Staff'
import { Students } from '@/pages/operator/Students'
import { StudentDetail } from '@/pages/operator/StudentDetail'
import { Applications } from '@/pages/operator/Applications'
import { ApplicationReview } from '@/pages/operator/ApplicationReview'
import { Routes as RoutesPage } from '@/pages/operator/Routes'
import { RouteFormPage } from '@/pages/operator/RouteForm'
import { Finances } from '@/pages/operator/Finances'
import { NextBills } from '@/pages/operator/NextBills'
import { BillDetail } from '@/pages/operator/BillDetail'
import { Settings } from '@/pages/operator/Settings'
import { BillingSettings } from '@/pages/operator/BillingSettings'
import { TermsSettings } from '@/pages/operator/TermsSettings'
import { TransitCenters } from '@/pages/operator/TransitCenters'
import { TransitCenterPrice } from '@/pages/operator/TransitCenterPrice'
import { TransitRequestReview } from '@/pages/operator/TransitRequestReview'
import { TransitLayout } from '@/layouts/TransitLayout'
import { TransitHome } from '@/pages/transit/Home'
import { TransitStudents } from '@/pages/transit/Students'
import { ParentDashboard } from '@/pages/parent/Dashboard'
import { ParentTrack } from '@/pages/parent/Track'
import { ParentInvoices } from '@/pages/parent/Invoices'
import { ParentInvoiceDetail } from '@/pages/parent/InvoiceDetail'
import { ParentProfilePage } from '@/pages/parent/Profile'
import { EnrollChild } from '@/pages/parent/EnrollChild'
import { ChildProfile } from '@/pages/parent/ChildProfile'
import { PayInvoices } from '@/pages/parent/PayInvoices'
import { PayReturn } from '@/pages/parent/PayReturn'
import { AdminDashboard } from '@/pages/admin/Dashboard'
import { AdminOperators } from '@/pages/admin/Operators'
import { AdminOperatorPage } from '@/pages/admin/OperatorDetail'
import { AdminTransactions } from '@/pages/admin/Transactions'
import { AdminOperatorEdit } from '@/pages/admin/OperatorEdit'
import { AdminInbox } from '@/pages/admin/Inbox'
import { AdminInboxMessage } from '@/pages/admin/InboxMessage'
import { AdminAnnouncements } from '@/pages/admin/Announcements'
import { AdminAnnouncementEdit } from '@/pages/admin/AnnouncementEdit'
import { AdminSystem } from '@/pages/admin/System'
import { AdminMessages } from '@/pages/admin/Messages'
import { AdminParentsReport } from '@/pages/admin/ParentsReport'
import { AdminPlans } from '@/pages/admin/Plans'
import { AdminPlanEdit } from '@/pages/admin/PlanEdit'
import { AdminTeam } from '@/pages/admin/Team'
import { AdminTeamAdd } from '@/pages/admin/TeamAdd'
import { AdminTransitCenters } from '@/pages/admin/TransitCenters'
import { AdminTransitCenterForm } from '@/pages/admin/TransitCenterForm'
import { AdminActivityLog } from '@/pages/admin/ActivityLog'

function App() {
  return (
    <BrowserRouter>
      <BrandHead />
      <LocaleByUrl />
      <RouteSeo />
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/operators" element={<Operators />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          {/* The same pages in Malay: the /ms address decides the language (see LocaleByUrl). */}
          <Route path="/ms" element={<Landing />} />
          <Route path="/ms/operators" element={<Operators />} />
          <Route path="/ms/about" element={<About />} />
          <Route path="/ms/contact" element={<Contact />} />
          <Route path="/ms/terms" element={<Terms />} />
          <Route path="/ms/privacy" element={<Privacy />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/signup" element={<OperatorSignup />} />
          <Route path="/ms/signup" element={<OperatorSignup />} />
          <Route path="/register/:code" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute role="operator" />}>
          <Route element={<OperatorLayout />}>
            <Route path="/operator/dashboard" element={<OperatorDashboard />} />
            <Route
              path="/operator/live"
              element={FEATURES.operatorLive ? <OperatorLive /> : <Navigate to="/operator/dashboard" replace />}
            />
            <Route path="/operator/students" element={<Students />} />
            <Route path="/operator/students/:id" element={<StudentDetail />} />
            <Route path="/operator/applications" element={<Applications />} />
            <Route path="/operator/applications/:id" element={<ApplicationReview />} />
            <Route path="/operator/finances" element={<Finances />} />
            <Route path="/operator/next-bills" element={<NextBills />} />
            <Route path="/operator/finances/bills/:id" element={<BillDetail />} />
            <Route path="/operator/settings" element={<SettingsLayout />}>
              <Route index element={<Settings />} />
              <Route path="billing" element={<BillingSettings />} />
              <Route path="terms" element={<TermsSettings />} />
            </Route>
            {/* Fleet management lives in the menu now; the old Settings addresses still work. */}
            <Route path="/operator/routes" element={<RoutesPage />} />
            <Route path="/operator/routes/new" element={<RouteFormPage />} />
            <Route path="/operator/routes/:id/edit" element={<RouteFormPage />} />
            <Route path="/operator/buses" element={<Buses />} />
            <Route path="/operator/staff" element={<Staff />} />
            <Route path="/operator/transit-centers" element={<TransitCenters />} />
            <Route path="/operator/transit-centers/:id" element={<TransitCenterPrice />} />
            {/* The list moved into a tab of Applications; this keeps old emails and bookmarks working. */}
            <Route path="/operator/transit-requests" element={<Navigate to="/operator/applications?tab=transit" replace />} />
            <Route path="/operator/transit-requests/:id" element={<TransitRequestReview />} />
            <Route path="/operator/settings/routes" element={<Navigate to="/operator/routes" replace />} />
            <Route path="/operator/settings/buses" element={<Navigate to="/operator/buses" replace />} />
            <Route path="/operator/settings/staff" element={<Navigate to="/operator/staff" replace />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute role="transit" />}>
          <Route element={<TransitLayout />}>
            <Route path="/transit/home" element={<TransitHome />} />
            <Route path="/transit/students" element={<TransitStudents />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute role="parent" />}>
          <Route element={<ParentLayout />}>
            <Route path="/parent/dashboard" element={<ParentDashboard />} />
            <Route
              path="/parent/track"
              element={FEATURES.parentTrack ? <ParentTrack /> : <Navigate to="/parent/dashboard" replace />}
            />
            <Route path="/parent/invoices" element={<ParentInvoices />} />
            <Route path="/parent/invoices/:id" element={<ParentInvoiceDetail />} />
            <Route path="/parent/profile" element={<ParentProfilePage />} />
            <Route path="/parent/enroll" element={<EnrollChild />} />
            <Route path="/parent/children/:id" element={<ChildProfile />} />
            <Route path="/parent/invoices/pay" element={<PayInvoices />} />
            <Route path="/parent/invoices/pay/return/:attemptId" element={<PayReturn />} />
            <Route path="/parent/enroll/return/:attemptId" element={<PayReturn />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute role="platform" />}>
          <Route element={<SaasAdminLayout />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/operators" element={<AdminOperators />} />
            <Route path="/admin/operators/:id" element={<AdminOperatorPage />} />
            <Route path="/admin/operators/:id/edit" element={<AdminOperatorEdit />} />
            <Route path="/admin/transactions" element={<AdminTransactions />} />
            <Route path="/admin/plans" element={<AdminPlans />} />
            <Route path="/admin/plans/new" element={<AdminPlanEdit />} />
            <Route path="/admin/plans/:id" element={<AdminPlanEdit />} />
            <Route path="/admin/inbox" element={<AdminInbox />} />
            <Route path="/admin/inbox/:id" element={<AdminInboxMessage />} />
            <Route path="/admin/announcements" element={<AdminAnnouncements />} />
            <Route path="/admin/announcements/new" element={<AdminAnnouncementEdit />} />
            <Route path="/admin/announcements/:id" element={<AdminAnnouncementEdit />} />
            <Route path="/admin/system" element={<AdminSystem />} />
            <Route path="/admin/messages" element={<AdminMessages />} />
            <Route path="/admin/parents" element={<AdminParentsReport />} />
            <Route path="/admin/team" element={<AdminTeam />} />
            <Route path="/admin/team/new" element={<AdminTeamAdd />} />
            <Route path="/admin/transit-centers" element={<AdminTransitCenters />} />
            <Route path="/admin/transit-centers/new" element={<AdminTransitCenterForm />} />
            <Route path="/admin/transit-centers/:id" element={<AdminTransitCenterForm />} />
            <Route path="/admin/activity" element={<AdminActivityLog />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
