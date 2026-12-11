<?php

use App\Http\Controllers\Api\Admin\ActivityLogController;
use App\Http\Controllers\Api\Admin\AnnouncementController as AdminAnnouncementController;
use App\Http\Controllers\Api\Admin\BillplzSettingsController;
use App\Http\Controllers\Api\Admin\BrandController;
use App\Http\Controllers\Api\Admin\ContactMessageController;
use App\Http\Controllers\Api\Admin\DashboardController as AdminDashboardController;
use App\Http\Controllers\Api\Admin\EmailTemplateController;
use App\Http\Controllers\Api\Admin\ImpersonationController;
use App\Http\Controllers\Api\Admin\IntegrationSettingsController;
use App\Http\Controllers\Api\Admin\NotificationController;
use App\Http\Controllers\Api\Admin\OperatorController as AdminOperatorController;
use App\Http\Controllers\Api\Admin\OperatorNoteController;
use App\Http\Controllers\Api\Admin\ParentReportController;
use App\Http\Controllers\Api\Admin\PaymentAttemptController;
use App\Http\Controllers\Api\Admin\PlanController;
use App\Http\Controllers\Api\Admin\SystemController;
use App\Http\Controllers\Api\Admin\TeamController;
use App\Http\Controllers\Api\Admin\TransactionController as AdminTransactionController;
use App\Http\Controllers\Api\Admin\TransitCenterController as AdminTransitCenterController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Driver\AuthController as DriverAuthController;
use App\Http\Controllers\Api\Driver\TripController as DriverTripController;
use App\Http\Controllers\Api\Operator\AnnouncementController as OperatorAnnouncementController;
use App\Http\Controllers\Api\Operator\BillingConfigController;
use App\Http\Controllers\Api\Operator\BusController;
use App\Http\Controllers\Api\Operator\DashboardController;
use App\Http\Controllers\Api\Operator\DepositSettingsController;
use App\Http\Controllers\Api\Operator\DiscountConfigController;
use App\Http\Controllers\Api\Operator\InvoiceController;
use App\Http\Controllers\Api\Operator\InvoiceItemController;
use App\Http\Controllers\Api\Operator\NextBillsController;
use App\Http\Controllers\Api\Operator\OutstandingController;
use App\Http\Controllers\Api\Operator\PaymentController;
use App\Http\Controllers\Api\Operator\ProfileController;
use App\Http\Controllers\Api\Operator\RouteController;
use App\Http\Controllers\Api\Operator\StaffController;
use App\Http\Controllers\Api\Operator\StudentApplicationController;
use App\Http\Controllers\Api\Operator\StudentController;
use App\Http\Controllers\Api\Operator\TermsController;
use App\Http\Controllers\Api\Operator\TransactionController;
use App\Http\Controllers\Api\Operator\TransitCenterController;
use App\Http\Controllers\Api\Operator\TransitRequestController;
use App\Http\Controllers\Api\Operator\TripController as OperatorTripController;
use App\Http\Controllers\Api\ParentPortal\AuthController as ParentAuthController;
use App\Http\Controllers\Api\ParentPortal\InvoiceController as ParentInvoiceController;
use App\Http\Controllers\Api\ParentPortal\PaymentController as ParentPaymentController;
use App\Http\Controllers\Api\ParentPortal\ProfileController as ParentProfileController;
use App\Http\Controllers\Api\ParentPortal\QuoteController;
use App\Http\Controllers\Api\ParentPortal\RouteController as ParentRouteController;
use App\Http\Controllers\Api\ParentPortal\StudentApplicationController as ParentStudentApplicationController;
use App\Http\Controllers\Api\ParentPortal\StudentController as ParentStudentController;
use App\Http\Controllers\Api\ParentPortal\TermsAcceptanceController;
use App\Http\Controllers\Api\ParentPortal\TripController as ParentTripController;
use App\Http\Controllers\Api\Public\BrandController as PublicBrandController;
use App\Http\Controllers\Api\Public\ContactController;
use App\Http\Controllers\Api\Public\EmailCodeController;
use App\Http\Controllers\Api\Public\OperatorRegistrationController;
use App\Http\Controllers\Api\Public\PasswordResetController;
use App\Http\Controllers\Api\Public\RegistrationController;
use App\Http\Controllers\Api\Transit\CenterController as TransitCenterSelfController;
use App\Http\Controllers\Api\Transit\RequestController as TransitPortalRequestController;
use App\Http\Controllers\Api\Transit\StudentController as TransitPortalStudentController;
use App\Http\Controllers\Api\Webhooks\BillplzController as BillplzWebhookController;
use Illuminate\Support\Facades\Route;

// Wrong passwords are counted per email inside login (see LoginThrottle); this caps one
// network address trying many different emails.
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

// "Forgot password": email -> one-time code -> new password.
Route::post('/forgot-password', [EmailCodeController::class, 'sendForPasswordReset'])->middleware('throttle:email-code-send');
Route::post('/forgot-password/verify', [EmailCodeController::class, 'verifyForPasswordReset'])->middleware('throttle:email-code-check');
Route::post('/forgot-password/reset', [PasswordResetController::class, 'resetWithCode'])->middleware('throttle:password-reset');
// Invitation links (new team member, new operator owner) still arrive as a token.
Route::post('/reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:password-reset');

// Public and each one emails the platform Owners, so it must not be scriptable.
Route::post('/register-operator', [OperatorRegistrationController::class, 'store'])->middleware('throttle:public-forms');

Route::post('/contact', [ContactController::class, 'store'])->middleware('throttle:public-forms');

// The platform's name and logo, for the login page and the mobile apps before anyone logs in.
Route::get('/brand', [PublicBrandController::class, 'show']);

Route::get('/register/{operatorCode}', [RegistrationController::class, 'show']);
Route::post('/register/{operatorCode}', [RegistrationController::class, 'store'])->middleware('throttle:registration');

// Sign-up and "forgot password" start by proving the email with a one-time code.
// Each kind of call has its own per-network limit (see AppServiceProvider); the limits
// that stop guessing and inbox flooding are per email address (see EmailOtp).
Route::post('/register/{operatorCode}/email-code', [EmailCodeController::class, 'sendForParent'])->middleware('throttle:email-code-send');
Route::post('/register/{operatorCode}/email-code/verify', [EmailCodeController::class, 'verifyForParent'])->middleware('throttle:email-code-check');
Route::post('/register-operator/email-code', [EmailCodeController::class, 'sendForOperator'])->middleware('throttle:email-code-send');
Route::post('/register-operator/email-code/verify', [EmailCodeController::class, 'verifyForOperator'])->middleware('throttle:email-code-check');

// Billplz posts payment results here. Unauthenticated; X Signature is the auth.
Route::post('/webhooks/billplz', [BillplzWebhookController::class, 'callback'])->middleware('throttle:120,1');

Route::post('/driver/login', [DriverAuthController::class, 'login'])->middleware('throttle:driver-login');
Route::post('/parent/login', [ParentAuthController::class, 'login'])->middleware('throttle:10,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    // Outside the admin group on purpose: while impersonating, the session is the operator's.
    Route::post('/impersonation/stop', [ImpersonationController::class, 'stop']);

    // Platform team: Owner (saas_admin), Finance and Support. Everyone may look;
    // what each level may change is gated per route by permission.
    Route::middleware('role:saas_admin|saas_finance|saas_support')->prefix('admin')->group(function () {
        Route::get('dashboard/summary', [AdminDashboardController::class, 'summary']);
        Route::get('dashboard/trends', [AdminDashboardController::class, 'trends']);
        Route::get('dashboard/attention', [AdminDashboardController::class, 'attention']);
        Route::get('operators', [AdminOperatorController::class, 'index']);
        Route::get('operators/options', [AdminOperatorController::class, 'options']);
        Route::get('operators/{operator}', [AdminOperatorController::class, 'show']);
        Route::get('transit-centers', [AdminTransitCenterController::class, 'index']);
        Route::get('transit-centers/{transitCenter}', [AdminTransitCenterController::class, 'show']);
        Route::get('transactions', [AdminTransactionController::class, 'index']);
        Route::get('payment-attempts', [PaymentAttemptController::class, 'index']);
        Route::get('transactions/export', [AdminTransactionController::class, 'export'])
            ->middleware('permission:transactions.export');

        Route::get('plans', [PlanController::class, 'index']);

        Route::middleware('permission:plans.manage')->group(function () {
            Route::post('plans', [PlanController::class, 'store']);
            Route::put('plans/{plan}', [PlanController::class, 'update']);
            Route::delete('plans/{plan}', [PlanController::class, 'destroy']);
            Route::put('operators/{operator}/plan', [PlanController::class, 'assign']);
        });

        Route::middleware('permission:operators.edit')->group(function () {
            Route::put('operators/{operator}', [AdminOperatorController::class, 'update']);
            // Transit centers are added and changed by the platform team only.
            Route::post('transit-centers', [AdminTransitCenterController::class, 'store']);
            Route::put('transit-centers/{transitCenter}', [AdminTransitCenterController::class, 'update']);
            Route::post('transit-centers/{transitCenter}/login', [AdminTransitCenterController::class, 'sendLogin']);
            Route::post('operators/{operator}/password-reset', [AdminOperatorController::class, 'sendPasswordReset']);
            Route::get('operators/{operator}/notes', [OperatorNoteController::class, 'index']);
            Route::post('operators/{operator}/notes', [OperatorNoteController::class, 'store']);
            Route::delete('operators/{operator}/notes/{note}', [OperatorNoteController::class, 'destroy']);
        });

        Route::middleware('permission:operators.suspend')->group(function () {
            Route::post('operators/{operator}/suspend', [AdminOperatorController::class, 'suspend']);
            Route::post('operators/{operator}/reactivate', [AdminOperatorController::class, 'reactivate']);
        });

        Route::post('operators/{operator}/impersonate', [ImpersonationController::class, 'start'])
            ->middleware('permission:operators.impersonate');

        Route::middleware('permission:gateway.manage')->group(function () {
            Route::put('operators/{operator}/billplz', [BillplzSettingsController::class, 'update']);
            Route::post('operators/{operator}/billplz/test', [BillplzSettingsController::class, 'test']);
            Route::delete('operators/{operator}/billplz', [BillplzSettingsController::class, 'destroy']);
        });

        Route::middleware('permission:support.manage')->group(function () {
            Route::get('inbox', [ContactMessageController::class, 'index']);
            Route::get('inbox/summary', [ContactMessageController::class, 'summary']);
            Route::get('inbox/{message}', [ContactMessageController::class, 'show']);
            Route::post('inbox/{message}/handle', [ContactMessageController::class, 'handle']);
            Route::post('inbox/{message}/reopen', [ContactMessageController::class, 'reopen']);

            Route::get('announcements', [AdminAnnouncementController::class, 'index']);
            Route::post('announcements', [AdminAnnouncementController::class, 'store']);
            Route::put('announcements/{announcement}', [AdminAnnouncementController::class, 'update']);
            Route::delete('announcements/{announcement}', [AdminAnnouncementController::class, 'destroy']);
        });

        // Owner only: outside-service credentials. The test calls send real messages, so they are throttled.
        Route::middleware('permission:settings.manage')->prefix('settings')->group(function () {
            Route::get('/', [IntegrationSettingsController::class, 'show']);
            Route::put('brevo', [IntegrationSettingsController::class, 'updateBrevo']);
            Route::post('brevo/test', [IntegrationSettingsController::class, 'testBrevo'])->middleware('throttle:10,1');
            Route::put('whatsapp', [IntegrationSettingsController::class, 'updateWhatsApp']);
            Route::post('whatsapp/test', [IntegrationSettingsController::class, 'testWhatsApp'])->middleware('throttle:10,1');
            Route::delete('{provider}', [IntegrationSettingsController::class, 'destroy']);
        });

        // Owner only: group totals about parents (never individuals).
        Route::get('reports/parents', [ParentReportController::class, 'show'])
            ->middleware('permission:reports.view');

        // Owner only: which automatic messages are on, and what was sent.
        // Owner only: the platform's own name, icon and logo.
        Route::middleware('permission:settings.manage')->prefix('brand')->group(function () {
            Route::get('/', [BrandController::class, 'show']);
            Route::put('/', [BrandController::class, 'update']);
            Route::post('{part}', [BrandController::class, 'upload']);
            Route::delete('{part}', [BrandController::class, 'destroy']);
        });

        Route::middleware('permission:settings.manage')->prefix('notifications')->group(function () {
            Route::get('/', [NotificationController::class, 'index']);
            Route::get('log', [NotificationController::class, 'log']);
            // What the parent emails look like, and the wording the Owner can change.
            Route::get('templates', [EmailTemplateController::class, 'index']);
            Route::post('templates/{template}/preview', [EmailTemplateController::class, 'preview']);
            Route::put('templates/{template}', [EmailTemplateController::class, 'update']);
            Route::delete('templates/{template}', [EmailTemplateController::class, 'destroy']);
            Route::put('{type}', [NotificationController::class, 'update']);
        });

        Route::middleware('permission:team.manage')->group(function () {
            Route::get('system', [SystemController::class, 'show']);
            Route::get('team', [TeamController::class, 'index']);
            Route::post('team', [TeamController::class, 'store']);
            Route::put('team/{user}', [TeamController::class, 'update']);
            Route::post('team/{user}/deactivate', [TeamController::class, 'deactivate']);
            Route::post('team/{user}/reactivate', [TeamController::class, 'reactivate']);
            Route::get('activity', [ActivityLogController::class, 'index']);
            Route::get('activity/actions', [ActivityLogController::class, 'actions']);
        });
    });

    Route::middleware('tenant')->group(function () {
        Route::middleware('role:operator_admin|operator_staff')->prefix('operator')->group(function () {
            Route::apiResource('buses', BusController::class)->except(['store', 'update', 'destroy']);
            Route::apiResource('staff', StaffController::class)->except(['store', 'update', 'destroy']);
            Route::apiResource('routes', RouteController::class)->except(['store', 'update', 'destroy']);
            Route::get('discount-config', [DiscountConfigController::class, 'show']);
            Route::get('billing-config', [BillingConfigController::class, 'show']);
            Route::get('deposit-settings', [DepositSettingsController::class, 'show']);
            Route::get('terms', [TermsController::class, 'show']);
            Route::get('next-bills', [NextBillsController::class, 'index']);
            Route::get('next-bills/summary', [NextBillsController::class, 'summary']);
            Route::get('invoices', [InvoiceController::class, 'index']);
            Route::get('invoices/export', [InvoiceController::class, 'export']);
            Route::get('invoices/{invoice}', [InvoiceController::class, 'show']);
            Route::get('payments', [TransactionController::class, 'index']);
            Route::get('payments/export', [TransactionController::class, 'export']);
            Route::get('payments/{payment}/receipt', [TransactionController::class, 'receipt']);
            Route::get('outstanding', [OutstandingController::class, 'index']);
            Route::get('dashboard/summary', [DashboardController::class, 'summary']);
            Route::get('announcements/active', [OperatorAnnouncementController::class, 'active']);
            // Where today's buses are (the Tracker page).
            Route::get('trips', [OperatorTripController::class, 'index']);
            Route::get('students', [StudentController::class, 'index']);
            Route::get('students/{student}', [StudentController::class, 'show']);
            Route::get('student-applications', [StudentApplicationController::class, 'index']);
            Route::get('student-applications/{studentApplication}', [StudentApplicationController::class, 'show']);
            Route::get('student-applications/{studentApplication}/deposit-receipt', [StudentApplicationController::class, 'depositReceipt']);
            Route::get('transit-centers', [TransitCenterController::class, 'index']);
            Route::get('transit-centers/{transitCenter}', [TransitCenterController::class, 'show']);
            Route::get('transit-requests', [TransitRequestController::class, 'index']);
            Route::get('transit-requests/{transitRequest}', [TransitRequestController::class, 'show']);

            Route::middleware('role:operator_admin')->group(function () {
                Route::apiResource('buses', BusController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('staff', StaffController::class)->only(['store', 'update', 'destroy']);
                Route::apiResource('routes', RouteController::class)->only(['store', 'update', 'destroy']);
                Route::put('discount-config', [DiscountConfigController::class, 'update']);
                Route::put('billing-config', [BillingConfigController::class, 'update']);
                Route::put('deposit-settings', [DepositSettingsController::class, 'update']);
                Route::put('terms', [TermsController::class, 'update']);
                Route::post('next-bills', [NextBillsController::class, 'store']);
                Route::post('invoices', [InvoiceController::class, 'store']);
                Route::post('invoices/{invoice}/payments', [PaymentController::class, 'store']);
                Route::post('invoices/{invoice}/items', [InvoiceItemController::class, 'store']);
                Route::delete('invoices/{invoice}/items/{item}', [InvoiceItemController::class, 'destroy']);
                Route::post('invoices/{invoice}/void', [InvoiceController::class, 'void']);
                Route::put('students/{student}', [StudentController::class, 'update']);
                Route::post('students/{student}/transit-plans/{transitRequest}/end', [StudentController::class, 'endTransitPlan']);
                Route::put('profile', [ProfileController::class, 'update']);
                Route::post('profile/logo', [ProfileController::class, 'updateLogo']);
                Route::post('buses/{bus}/avatar', [BusController::class, 'uploadAvatar']);
                Route::post('staff/{staff}/avatar', [StaffController::class, 'uploadAvatar']);
                Route::post('staff/{staff}/login', [StaffController::class, 'provisionLogin']);
                Route::post('student-applications/{studentApplication}/approve', [StudentApplicationController::class, 'approve']);
                Route::post('student-applications/{studentApplication}/reject', [StudentApplicationController::class, 'reject']);
                Route::post('student-applications/{studentApplication}/deposit-refunded', [StudentApplicationController::class, 'markDepositRefunded']);
                Route::put('transit-centers/{transitCenter}/price', [TransitCenterController::class, 'updatePrice']);
                Route::post('transit-requests/{transitRequest}/approve', [TransitRequestController::class, 'approve']);
                Route::post('transit-requests/{transitRequest}/reject', [TransitRequestController::class, 'reject']);
            });
        });

        Route::middleware('role:driver')->prefix('driver')->group(function () {
            Route::post('logout', [DriverAuthController::class, 'logout']);
            Route::get('trips/today', [DriverTripController::class, 'today']);
            Route::post('trips/{trip}/start', [DriverTripController::class, 'start']);
            Route::post('trips/{trip}/end', [DriverTripController::class, 'end']);
            Route::post('trips/{trip}/location', [DriverTripController::class, 'postLocation']);
            Route::get('trips/{trip}/roster', [DriverTripController::class, 'roster']);
            Route::put('trips/{trip}/students/{student}/status', [DriverTripController::class, 'setStudentStatus']);
            Route::post('trips/{trip}/students/{student}/board', [DriverTripController::class, 'boardStudent']);
            Route::post('trips/{trip}/students/{student}/alight', [DriverTripController::class, 'alightStudent']);
        });

        Route::middleware('role:transit_center')->prefix('transit')->group(function () {
            Route::get('center', [TransitCenterSelfController::class, 'show']);
            Route::get('center/stats', [TransitCenterSelfController::class, 'stats']);
            Route::get('students', [TransitPortalStudentController::class, 'index']);
            Route::get('students/{student}', [TransitPortalStudentController::class, 'show']);
            Route::get('children', [TransitPortalRequestController::class, 'children']);
            Route::get('requests', [TransitPortalRequestController::class, 'index']);
            // Each request emails the operator; a center has no reason to send many a minute.
            Route::post('requests', [TransitPortalRequestController::class, 'store'])->middleware('throttle:10,1');
            Route::post('requests/stop', [TransitPortalRequestController::class, 'stop'])->middleware('throttle:10,1');
            Route::post('requests/{transitRequest}/cancel', [TransitPortalRequestController::class, 'cancel']);
        });

        Route::middleware('role:parent')->prefix('parent')->group(function () {
            Route::post('logout', [ParentAuthController::class, 'logout']);
            Route::get('routes', [ParentRouteController::class, 'index']);
            Route::get('students', [ParentStudentController::class, 'index']);
            // Today's trips for the parent's own children, with the bus position while it matters.
            Route::get('trips', [ParentTripController::class, 'index']);
            Route::put('students/{student}', [ParentStudentController::class, 'update']);
            Route::post('students/{student}/avatar', [ParentStudentController::class, 'uploadAvatar']);
            Route::get('student-applications', [ParentStudentApplicationController::class, 'index']);
            // Each application emails the operator; a parent has no reason to send many a minute.
            Route::post('student-applications', [ParentStudentApplicationController::class, 'store'])
                ->middleware('throttle:10,1');
            Route::post('student-applications/deposit', [ParentPaymentController::class, 'depositAll'])
                ->middleware('throttle:10,1');
            Route::post('student-applications/{studentApplication}/deposit', [ParentPaymentController::class, 'deposit'])
                ->middleware('throttle:10,1');
            Route::get('student-applications/{studentApplication}/deposit-receipt', [ParentStudentApplicationController::class, 'depositReceipt']);
            Route::post('quote', [QuoteController::class, 'store']);
            Route::get('invoices', [ParentInvoiceController::class, 'index']);
            Route::get('payments/{payment}/receipt', [ParentInvoiceController::class, 'paymentReceipt']);
            Route::get('payments/config', [ParentPaymentController::class, 'config']);
            Route::post('payments', [ParentPaymentController::class, 'store']);
            Route::get('payments/{attempt}', [ParentPaymentController::class, 'show']);
            Route::post('payments/{attempt}/confirm', [ParentPaymentController::class, 'confirm']);
            Route::put('profile', [ParentProfileController::class, 'update']);
            Route::put('profile/about', [ParentProfileController::class, 'updateAbout']);
            Route::post('profile/avatar', [ParentProfileController::class, 'uploadAvatar']);
            Route::put('profile/password', [ParentProfileController::class, 'updatePassword']);
            Route::get('terms-acceptance', [TermsAcceptanceController::class, 'show']);
        });
    });
});
