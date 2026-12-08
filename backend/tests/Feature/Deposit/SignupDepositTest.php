<?php

namespace Tests\Feature\Deposit;

use App\Enums\PaymentAttemptStatus;
use App\Models\BusOperator;
use App\Models\NotificationLog;
use App\Models\PaymentAttempt;
use App\Models\Route;
use App\Models\StudentApplication;
use App\Models\User;
use App\Services\BillplzService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

class SignupDepositTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private const KEY = 'xsig-test-key';

    protected function setUp(): void
    {
        parent::setUp();

        // Midday in Malaysia: inside the parent-email window, so receipts aren't delayed.
        $this->travelTo(Carbon::parse('2026-12-08 12:00:00', 'Asia/Kuala_Lumpur'));
    }

    private function tenant(bool $deposit = true, bool $billplz = true): BusOperator
    {
        $tenant = $this->createTenant(['company_name' => 'Sunrise Transport']);

        if ($billplz) {
            $tenant->forceFill([
                'billplz_secret_key' => 'sk_secret',
                'billplz_x_signature_key' => self::KEY,
                'billplz_collection_id' => 'col123',
                'billplz_sandbox' => true,
            ])->save();
        }

        if ($deposit) {
            $tenant->update(['deposit_enabled' => true, 'deposit_amount' => 50, 'deposit_note' => 'Non-refundable after 30 days.']);
        }

        return $tenant->fresh();
    }

    private function fakeBillplz(): void
    {
        Http::fake([
            'www.billplz-sandbox.com/api/v3/bills' => Http::response([
                'id' => 'bill_dep',
                'url' => 'https://www.billplz-sandbox.com/bills/bill_dep',
            ], 200),
        ]);
    }

    /** @return array{0: User, 1: StudentApplication} */
    private function applyAsParent(BusOperator $tenant, array $extra = []): array
    {
        [$user] = $this->createParent($tenant, ['email' => 'aminah@example.test'], ['full_name' => 'Aminah', 'email' => 'aminah@example.test']);

        $id = $this->actingAs($user)->postJson('/api/parent/student-applications', [
            'full_name' => 'Ali',
            'ic_number' => '180304-01-1111',
            'school_name' => 'SK Demo',
            'package_type' => 'return',
            ...$extra,
        ])->assertCreated()->json('id');

        return [$user, StudentApplication::findOrFail($id)];
    }

    private function paidCallback(PaymentAttempt $attempt, array $overrides = []): array
    {
        $params = [
            'id' => $attempt->billplz_bill_id,
            'collection_id' => 'col123',
            'paid' => 'true',
            'state' => 'paid',
            'amount' => (string) $attempt->amountInCents(),
            'paid_amount' => (string) $attempt->amountInCents(),
            'due_at' => '2026-12-31',
            'email' => 'aminah@example.test',
            'mobile' => '',
            'name' => 'Aminah',
            'url' => 'https://www.billplz-sandbox.com/bills/'.$attempt->billplz_bill_id,
            'paid_at' => '2026-12-08 12:30:00 +0800',
            ...$overrides,
        ];

        return [...$params, 'x_signature' => BillplzService::sign($params, self::KEY)];
    }

    // ---- operator settings ----

    public function test_an_operator_admin_can_switch_the_deposit_on_with_an_amount_and_a_note(): void
    {
        $tenant = $this->tenant(deposit: false);
        $admin = $this->createOperatorAdmin($tenant);

        $this->actingAs($admin)->putJson('/api/operator/deposit-settings', [
            'deposit_enabled' => true,
            'deposit_amount' => 75.5,
            'deposit_note' => 'Kept if you withdraw.',
        ])->assertOk()
            ->assertJsonPath('deposit_enabled', true)
            ->assertJsonPath('deposit_amount', '75.50')
            ->assertJsonPath('online_payment_ready', true);

        $this->actingAs($admin)->getJson('/api/operator/deposit-settings')
            ->assertOk()->assertJsonPath('deposit_note', 'Kept if you withdraw.');
    }

    public function test_the_deposit_cannot_be_switched_on_without_online_payment_or_an_amount(): void
    {
        $noBillplz = $this->tenant(deposit: false, billplz: false);
        $this->actingAs($this->createOperatorAdmin($noBillplz))
            ->putJson('/api/operator/deposit-settings', ['deposit_enabled' => true, 'deposit_amount' => 50])
            ->assertStatus(422)->assertJsonValidationErrors('deposit_enabled');

        $withBillplz = $this->tenant(deposit: false);
        $this->actingAs($this->createOperatorAdmin($withBillplz))
            ->putJson('/api/operator/deposit-settings', ['deposit_enabled' => true])
            ->assertStatus(422)->assertJsonValidationErrors('deposit_amount');
    }

    public function test_staff_can_read_but_not_change_the_deposit_settings(): void
    {
        $tenant = $this->tenant(deposit: false);
        $staff = $this->createOperatorStaff($tenant);

        $this->actingAs($staff)->getJson('/api/operator/deposit-settings')->assertOk();
        $this->actingAs($staff)->putJson('/api/operator/deposit-settings', ['deposit_enabled' => false])->assertForbidden();
    }

    public function test_the_parent_is_told_whether_a_deposit_is_needed(): void
    {
        [$user] = $this->createParent($this->tenant());
        $this->actingAs($user)->getJson('/api/parent/payments/config')->assertOk()
            ->assertJsonPath('deposit_required', true)
            ->assertJsonPath('deposit_amount', '50.00')
            ->assertJsonPath('deposit_note', 'Non-refundable after 30 days.');

        [$other] = $this->createParent($this->tenant(deposit: false));
        $this->actingAs($other)->getJson('/api/parent/payments/config')->assertOk()
            ->assertJsonPath('deposit_required', false)
            ->assertJsonPath('deposit_amount', null);
    }

    // ---- applying ----

    public function test_without_a_deposit_applying_works_exactly_as_before(): void
    {
        $tenant = $this->tenant(deposit: false);
        [, $application] = $this->applyAsParent($tenant);

        $this->assertNull($application->deposit_status);
        $this->assertCount(1, NotificationLog::where('type', 'application_received')->get());
    }

    public function test_with_a_deposit_the_application_waits_for_payment_and_the_operator_is_not_told_yet(): void
    {
        $tenant = $this->tenant();
        [, $application] = $this->applyAsParent($tenant, ['parent_note' => 'Twins start together.']);

        $this->assertSame('unpaid', $application->deposit_status);
        $this->assertEquals(50, (float) $application->deposit_amount);
        $this->assertSame('Non-refundable after 30 days.', $application->deposit_note);
        $this->assertSame('Twins start together.', $application->parent_note);
        $this->assertCount(0, NotificationLog::where('type', 'application_received')->get());
    }

    public function test_a_later_settings_change_does_not_move_what_the_parent_was_asked_to_pay(): void
    {
        $tenant = $this->tenant();
        [, $application] = $this->applyAsParent($tenant);

        $tenant->update(['deposit_amount' => 999]);

        $this->assertEquals(50, (float) $application->fresh()->deposit_amount);
    }

    // ---- paying ----

    public function test_starting_the_deposit_payment_opens_a_bill_for_the_amount_fixed_at_apply_time(): void
    {
        $this->fakeBillplz();
        [$user, $application] = $this->applyAsParent($this->tenant());

        $response = $this->actingAs($user)
            ->postJson("/api/parent/student-applications/{$application->id}/deposit", ['amount' => 1])
            ->assertCreated();

        $attempt = PaymentAttempt::findOrFail($response->json('id'));
        $this->assertSame([$application->id], $attempt->studentApplications()->pluck('student_applications.id')->all());
        $this->assertEquals(50, (float) $attempt->amount);
        $this->assertSame('bill_dep', $attempt->billplz_bill_id);
        Http::assertSent(fn (HttpRequest $request) => (int) $request['amount'] === 5000
            && str_contains($request['redirect_url'], "/parent/enroll/return/{$attempt->id}"));
    }

    public function test_paying_twice_reuses_the_open_bill(): void
    {
        $this->fakeBillplz();
        [$user, $application] = $this->applyAsParent($this->tenant());

        $first = $this->actingAs($user)->postJson("/api/parent/student-applications/{$application->id}/deposit")->assertCreated();
        $second = $this->actingAs($user)->postJson("/api/parent/student-applications/{$application->id}/deposit")->assertOk();

        $this->assertSame($first->json('id'), $second->json('id'));
        $this->assertSame(1, PaymentAttempt::count());
    }

    public function test_only_the_parent_who_applied_can_pay_the_deposit(): void
    {
        $this->fakeBillplz();
        $tenant = $this->tenant();
        [, $application] = $this->applyAsParent($tenant);
        [$stranger] = $this->createParent($tenant);

        $this->actingAs($stranger)->postJson("/api/parent/student-applications/{$application->id}/deposit")->assertNotFound();
        Http::assertNothingSent();
    }

    public function test_an_application_with_no_deposit_due_cannot_be_paid(): void
    {
        $this->fakeBillplz();
        [$user, $application] = $this->applyAsParent($this->tenant(deposit: false));

        $this->actingAs($user)->postJson("/api/parent/student-applications/{$application->id}/deposit")->assertStatus(422);
        Http::assertNothingSent();
    }

    public function test_a_billplz_failure_leaves_the_application_unpaid_and_no_stray_checkout(): void
    {
        Http::fake(['*' => Http::response(['error' => 'x'], 401)]);
        [$user, $application] = $this->applyAsParent($this->tenant());

        $this->actingAs($user)->postJson("/api/parent/student-applications/{$application->id}/deposit")->assertStatus(502);

        $this->assertSame('unpaid', $application->fresh()->deposit_status);
        $this->assertSame(0, PaymentAttempt::count());
    }

    // ---- settling ----

    /** @return array{0: User, 1: StudentApplication, 2: PaymentAttempt} */
    private function startedDeposit(): array
    {
        $this->fakeBillplz();
        [$user, $application] = $this->applyAsParent($this->tenant());
        $id = $this->actingAs($user)->postJson("/api/parent/student-applications/{$application->id}/deposit")->json('id');

        return [$user, $application, PaymentAttempt::findOrFail($id)];
    }

    public function test_a_signed_paid_callback_marks_the_deposit_paid_emails_the_receipt_and_tells_the_operator(): void
    {
        [, $application, $attempt] = $this->startedDeposit();

        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk()->assertJsonPath('status', 'ok');

        $application = $application->fresh();
        $this->assertSame('paid', $application->deposit_status);
        $this->assertSame('bill_dep', $application->deposit_reference);
        $this->assertSame(PaymentAttemptStatus::Paid, $attempt->fresh()->status);
        $this->assertSame('D-'.str_pad((string) $application->id, 6, '0', STR_PAD_LEFT), $application->deposit_receipt_number);

        $receipt = NotificationLog::where('type', 'deposit_received')->sole();
        $this->assertSame('aminah@example.test', $receipt->recipient);
        $this->assertSame('sent', $receipt->status);
        $this->assertCount(1, NotificationLog::where('type', 'application_received')->get());
    }

    public function test_the_receipt_email_carries_the_pdf(): void
    {
        [, , $attempt] = $this->startedDeposit();

        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();

        $messages = Mail::mailer('array')->getSymfonyTransport()->messages();
        $receipt = collect($messages)->first(
            fn ($sent) => str_contains($sent->getOriginalMessage()->getSubject(), 'Deposit receipt'),
        );
        $this->assertNotNull($receipt);

        $attachments = $receipt->getOriginalMessage()->getAttachments();
        $this->assertCount(1, $attachments);
        $this->assertStringStartsWith('deposit-receipt-D-', $attachments[0]->getPreparedHeaders()->getHeaderParameter('Content-Disposition', 'filename'));
        $this->assertStringStartsWith('%PDF', $attachments[0]->getBody());
    }

    public function test_a_repeated_callback_changes_nothing_and_sends_nothing_twice(): void
    {
        [, $application, $attempt] = $this->startedDeposit();
        $params = $this->paidCallback($attempt);

        $this->postJson('/api/webhooks/billplz', $params)->assertOk();
        $paidAt = $application->fresh()->deposit_paid_at;
        $this->travel(2)->hours();
        $this->postJson('/api/webhooks/billplz', $params)->assertOk();

        $this->assertEquals($paidAt, $application->fresh()->deposit_paid_at);
        $this->assertCount(1, NotificationLog::where('type', 'deposit_received')->get());
        $this->assertCount(1, NotificationLog::where('type', 'application_received')->get());
    }

    public function test_a_wrong_amount_does_not_mark_the_deposit_paid(): void
    {
        [, $application, $attempt] = $this->startedDeposit();

        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt, ['paid_amount' => '100']))->assertOk();

        $this->assertSame('unpaid', $application->fresh()->deposit_status);
        $this->assertSame(PaymentAttemptStatus::Pending, $attempt->fresh()->status);
    }

    public function test_the_signed_browser_redirect_confirms_the_deposit_and_reports_the_receipt(): void
    {
        [$user, $application, $attempt] = $this->startedDeposit();

        $params = $this->paidCallback($attempt);
        $billplz = ['id' => $params['id'], 'paid' => 'true', 'paid_at' => $params['paid_at']];
        $signature = BillplzService::sign(BillplzService::prefixRedirectParams($billplz), self::KEY);

        $this->actingAs($user)->postJson("/api/parent/payments/{$attempt->id}/confirm", [
            'billplz' => [...$billplz, 'x_signature' => $signature],
        ])->assertOk()
            ->assertJsonPath('status', 'paid')
            ->assertJsonPath('deposit_receipts.0.application_id', $application->id)
            ->assertJsonPath('deposit_receipts.0.receipt_number', $application->fresh()->deposit_receipt_number)
            ->assertJsonPath('deposit_receipts.0.student_name', 'Ali')
            ->assertJsonPath('receipts', []);

        $this->assertSame('paid', $application->fresh()->deposit_status);
    }

    // ---- receipts ----

    public function test_the_parent_and_the_operator_can_download_the_deposit_receipt_but_a_stranger_cannot(): void
    {
        [$user, $application, $attempt] = $this->startedDeposit();
        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();
        $tenant = $application->busOperator;

        $this->actingAs($user)->get("/api/parent/student-applications/{$application->id}/deposit-receipt")
            ->assertOk()->assertHeader('content-type', 'application/pdf');
        $this->actingAs($this->createOperatorStaff($tenant))->get("/api/operator/student-applications/{$application->id}/deposit-receipt")
            ->assertOk()->assertHeader('content-type', 'application/pdf');

        [$stranger] = $this->createParent($tenant);
        $this->actingAs($stranger)->get("/api/parent/student-applications/{$application->id}/deposit-receipt")->assertNotFound();
    }

    public function test_there_is_no_receipt_before_the_deposit_is_paid(): void
    {
        [$user, $application] = $this->applyAsParent($this->tenant());

        $this->actingAs($user)->get("/api/parent/student-applications/{$application->id}/deposit-receipt")->assertNotFound();
    }

    // ---- the operator's side ----

    public function test_the_operator_only_sees_an_application_once_its_deposit_is_paid(): void
    {
        [, $application, $attempt] = $this->startedDeposit();
        $admin = $this->createOperatorAdmin($application->busOperator);

        $this->actingAs($admin)->getJson('/api/operator/student-applications?status=pending')->assertOk()->assertJsonCount(0);

        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();

        $this->actingAs($admin)->getJson('/api/operator/student-applications?status=pending')
            ->assertOk()->assertJsonCount(1)->assertJsonPath('0.deposit_status', 'paid');
    }

    public function test_an_application_cannot_be_approved_while_its_deposit_is_unpaid(): void
    {
        [, $application] = $this->applyAsParent($this->tenant());
        $tenant = $application->busOperator;
        $route = Route::factory()->create(['tenant_id' => $tenant->id, 'base_monthly_fee' => 150]);

        $this->actingAs($this->createOperatorAdmin($tenant))
            ->postJson("/api/operator/student-applications/{$application->id}/approve", ['route_id' => $route->id, 'school_name' => 'SK Demo'])
            ->assertStatus(422);

        $this->assertSame('pending', $application->fresh()->status);
    }

    public function test_a_paid_application_can_be_approved_and_the_deposit_stays_separate_from_the_first_bill(): void
    {
        [, $application, $attempt] = $this->startedDeposit();
        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();
        $tenant = $application->busOperator;
        $route = Route::factory()->create(['tenant_id' => $tenant->id, 'base_monthly_fee' => 150]);

        $this->actingAs($this->createOperatorAdmin($tenant))
            ->postJson("/api/operator/student-applications/{$application->id}/approve", ['route_id' => $route->id, 'school_name' => 'SK Demo'])
            ->assertOk()->assertJsonPath('status', 'approved');

        $invoice = $application->fresh()->resultingStudent->invoices()->firstOrFail();
        $this->assertEquals(150.0, (float) $invoice->final_amount);
        $this->assertSame('paid', $application->fresh()->deposit_status);
    }

    public function test_rejecting_a_paid_application_marks_the_deposit_refund_due_until_the_operator_ticks_it_off(): void
    {
        [, $application, $attempt] = $this->startedDeposit();
        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();
        $admin = $this->createOperatorAdmin($application->busOperator);

        $this->actingAs($admin)->postJson("/api/operator/student-applications/{$application->id}/reject", ['rejection_reason' => 'Full'])->assertOk();
        $this->assertSame('refund_due', $application->fresh()->deposit_status);

        $this->actingAs($admin)->postJson("/api/operator/student-applications/{$application->id}/deposit-refunded")->assertOk();
        $this->assertSame('refunded', $application->fresh()->deposit_status);

        $this->actingAs($admin)->postJson("/api/operator/student-applications/{$application->id}/deposit-refunded")->assertStatus(422);
    }

    public function test_only_a_paid_deposit_can_become_refund_due_and_staff_cannot_mark_a_refund(): void
    {
        $tenant = $this->tenant(deposit: false);
        [, $application] = $this->applyAsParent($tenant);
        $admin = $this->createOperatorAdmin($tenant);

        $this->actingAs($admin)->postJson("/api/operator/student-applications/{$application->id}/reject", ['rejection_reason' => 'Full'])->assertOk();
        $this->assertNull($application->fresh()->deposit_status);

        $this->actingAs($this->createOperatorStaff($tenant))
            ->postJson("/api/operator/student-applications/{$application->id}/deposit-refunded")->assertForbidden();
    }
}
