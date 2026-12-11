<?php

namespace Tests\Feature\Public;

use App\Enums\PaymentAttemptStatus;
use App\Models\BusOperator;
use App\Models\NotificationLog;
use App\Models\PaymentAttempt;
use App\Models\Route;
use App\Models\Student;
use App\Models\StudentApplication;
use App\Models\User;
use App\Services\BillplzService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

/** Registering with the children: each becomes an application with its own IC and sex. */
class RegistrationChildrenTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private const KEY = 'xsig-test-key';

    protected function setUp(): void
    {
        parent::setUp();

        // Midday in Malaysia: inside the parent-email window, so receipts aren't delayed.
        $this->travelTo(Carbon::parse('2026-12-08 12:00:00', 'Asia/Kuala_Lumpur'));
    }

    private function operator(bool $deposit = false): BusOperator
    {
        $tenant = $this->createTenant(['operator_code' => '10000', 'company_name' => 'Sunrise Transport']);

        if ($deposit) {
            $tenant->forceFill([
                'billplz_secret_key' => 'sk_secret',
                'billplz_x_signature_key' => self::KEY,
                'billplz_collection_id' => 'col123',
                'billplz_sandbox' => true,
                'deposit_enabled' => true,
                'deposit_amount' => 50,
            ])->save();
        }

        return $tenant->fresh();
    }

    private function child(array $overrides = []): array
    {
        return [
            'full_name' => 'Ali',
            // Born 4 Mar 2018; the last digit is odd, so a boy.
            'ic_number' => '180304-01-1111',
            'school_name' => 'SK Demo',
            'package_type' => 'return',
            ...$overrides,
        ];
    }

    private ?string $emailToken = null;

    private function register(array $children, array $overrides = [])
    {
        $this->ensureRole('parent');
        // The code is proven once per email; a refused attempt leaves the proof valid for the retry.
        $this->emailToken ??= $this->verifyEmail('aminah@example.test');

        return $this->fromFrontend()->postJson('/api/register/10000', [
            'full_name' => 'Aminah',
            'phone' => '0123456789',
            'email' => 'aminah@example.test',
            'password' => 'password123',
            'email_token' => $this->emailToken,
            'children' => $children,
            ...$overrides,
        ]);
    }

    public function test_registering_with_two_children_creates_an_application_for_each_with_ic_and_sex(): void
    {
        $tenant = $this->operator();

        $this->register([
            $this->child(),
            // Born 6 May 2019; the last digit is even, so a girl. Written without dashes on purpose.
            $this->child(['full_name' => 'Aisyah', 'ic_number' => '190506021236']),
        ])->assertCreated()->assertJsonPath('deposit_due', false);

        $parent = User::where('email', 'aminah@example.test')->firstOrFail()->parentProfile;
        $applications = StudentApplication::where('parent_id', $parent->id)->orderBy('id')->get();

        $this->assertCount(2, $applications);
        $this->assertSame(['Ali', 'Aisyah'], $applications->pluck('full_name')->all());
        // Stored as plain digits whatever was typed, and date of birth and sex come from the IC.
        $this->assertSame(['180304011111', '190506021236'], $applications->pluck('ic_number')->all());
        $this->assertSame(['male', 'female'], $applications->pluck('gender')->all());
        $this->assertSame(['2018-03-04', '2019-05-06'], $applications->map(fn ($a) => $a->date_of_birth->toDateString())->all());
        $this->assertSame([$tenant->id, $tenant->id], $applications->pluck('tenant_id')->all());
        $this->assertSame(['pending', 'pending'], $applications->pluck('status')->all());
        $this->assertNull($applications[0]->deposit_status);
    }

    public function test_the_operator_hears_about_each_child_when_there_is_no_deposit(): void
    {
        $this->operator();

        $this->register([$this->child(), $this->child(['full_name' => 'Aisyah', 'ic_number' => '190506021236'])])->assertCreated();

        $this->assertCount(2, NotificationLog::where('type', 'application_received')->get());
    }

    public function test_registering_without_children_still_works(): void
    {
        $this->operator();

        $this->register([])->assertCreated();
        $this->assertSame(0, StudentApplication::count());
    }

    public function test_a_child_needs_a_real_12_digit_ic_and_nothing_is_made_when_one_is_wrong(): void
    {
        $this->operator();

        $this->register([$this->child(['ic_number' => ''])])
            ->assertStatus(422)->assertJsonValidationErrors(['children.0.ic_number']);
        // Not 12 digits, an impossible date, and a birth date in the future are all refused.
        foreach (['MK-998877', '181301011111', '991231011111x', '271231011111', '180304001111', now()->addDay()->format('ymd').'011111'] as $bad) {
            $this->register([$this->child(), $this->child(['ic_number' => $bad])])
                ->assertStatus(422)->assertJsonValidationErrors(['children.1.ic_number']);
        }

        $this->assertNull(User::where('email', 'aminah@example.test')->first());
        $this->assertSame(0, StudentApplication::count());
    }

    public function test_the_refusal_says_what_is_wrong_with_the_ic(): void
    {
        $this->operator();

        $this->register([$this->child(['ic_number' => '181301011111'])])
            ->assertStatus(422)
            ->assertJsonPath('errors.children\.0\.ic_number.0', fn ($m) => true);

        $this->register([$this->child(['ic_number' => '181301011111'])])
            ->assertJsonFragment(['The date of birth in this IC number does not exist. Please check the first 6 digits.']);
        $this->register([$this->child(['ic_number' => '271231011111'])])
            ->assertJsonFragment(['This IC number gives an age over 25. Please check the first 6 digits.']);
    }

    public function test_date_of_birth_and_sex_come_from_the_ic_even_if_the_client_sends_others(): void
    {
        $this->operator();

        $this->register([$this->child(['date_of_birth' => '2000-01-01', 'gender' => 'female'])])->assertCreated();

        $application = StudentApplication::firstOrFail();
        $this->assertSame('2018-03-04', $application->date_of_birth->toDateString());
        $this->assertSame('male', $application->gender);
    }

    public function test_the_parents_own_ic_is_not_asked_at_signup(): void
    {
        $this->operator();

        $this->register([$this->child()])->assertCreated();

        $this->assertNull(User::where('email', 'aminah@example.test')->firstOrFail()->parentProfile->ic_number);
    }

    // ---- school: picked from what the operator has ----

    public function test_the_registration_page_lists_the_schools_the_operators_routes_go_to(): void
    {
        $tenant = $this->operator();
        foreach (['SK Taman Maju', 'SK Taman Maju', 'SMK Bukit', null, ''] as $school) {
            Route::factory()->create(['tenant_id' => $tenant->id, 'school_destination' => $school]);
        }
        $other = $this->createTenant();
        Route::factory()->create(['tenant_id' => $other->id, 'school_destination' => 'SK Someone Else']);

        $this->getJson('/api/register/10000')->assertOk()->assertExactJsonStructure([
            'company_name', 'logo_url', 'deposit_required', 'deposit_amount', 'deposit_note', 'schools', 'terms',
        ])->assertJsonPath('schools', ['SK Taman Maju', 'SMK Bukit']);
    }

    public function test_a_school_that_is_not_one_of_the_operators_is_refused(): void
    {
        $tenant = $this->operator();
        Route::factory()->create(['tenant_id' => $tenant->id, 'school_destination' => 'SK Taman Maju']);

        $this->register([$this->child(['school_name' => 'SK Elsewhere'])])
            ->assertStatus(422)->assertJsonValidationErrors(['children.0.school_name']);
        $this->register([$this->child(['school_name' => 'SK Taman Maju'])])->assertCreated();
    }

    public function test_an_operator_with_no_school_list_still_takes_a_typed_school(): void
    {
        $this->operator();

        $this->register([$this->child(['school_name' => 'SK Anywhere'])])->assertCreated();
        $this->assertSame('SK Anywhere', StudentApplication::firstOrFail()->school_name);
    }

    public function test_the_registration_page_tells_the_parent_what_the_deposit_is(): void
    {
        $this->operator(deposit: true);

        $this->getJson('/api/register/10000')->assertOk()
            ->assertJsonPath('deposit_required', true)
            ->assertJsonPath('deposit_amount', '50.00');
    }

    // ---- deposits for several children ----

    public function test_with_a_deposit_every_child_waits_for_it_and_the_parent_is_told_to_pay(): void
    {
        $this->operator(deposit: true);

        $this->register([$this->child(), $this->child(['full_name' => 'Aisyah', 'ic_number' => '190506021236'])])
            ->assertCreated()->assertJsonPath('deposit_due', true);

        $this->assertSame(['unpaid', 'unpaid'], StudentApplication::orderBy('id')->pluck('deposit_status')->all());
        $this->assertCount(0, NotificationLog::where('type', 'application_received')->get());
    }

    private function payAllDeposits(): array
    {
        Http::fake([
            'www.billplz-sandbox.com/api/v3/bills' => Http::response([
                'id' => 'bill_two',
                'url' => 'https://www.billplz-sandbox.com/bills/bill_two',
            ], 200),
        ]);

        $this->operator(deposit: true);
        $this->register([$this->child(), $this->child(['full_name' => 'Aisyah', 'ic_number' => '190506021236'])])->assertCreated();
        $user = User::where('email', 'aminah@example.test')->firstOrFail();

        $id = $this->actingAs($user)->postJson('/api/parent/student-applications/deposit')->assertCreated()->json('id');

        return [$user, PaymentAttempt::findOrFail($id)];
    }

    private function paidCallback(PaymentAttempt $attempt): array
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
        ];

        return [...$params, 'x_signature' => BillplzService::sign($params, self::KEY)];
    }

    public function test_one_payment_covers_every_childs_deposit(): void
    {
        [, $attempt] = $this->payAllDeposits();

        $this->assertEquals(100, (float) $attempt->amount);
        $this->assertCount(2, $attempt->studentApplications);
        Http::assertSent(fn ($request) => (int) $request['amount'] === 10000);
    }

    public function test_paying_marks_every_child_paid_sends_one_email_with_two_receipts_and_tells_the_operator_twice(): void
    {
        [, $attempt] = $this->payAllDeposits();

        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();

        $this->assertSame(PaymentAttemptStatus::Paid, $attempt->fresh()->status);
        $this->assertSame(['paid', 'paid'], StudentApplication::orderBy('id')->pluck('deposit_status')->all());
        $this->assertCount(2, NotificationLog::where('type', 'application_received')->get());

        $this->assertCount(1, NotificationLog::where('type', 'deposit_received')->get());
        $receipt = collect(Mail::mailer('array')->getSymfonyTransport()->messages())->first(
            fn ($sent) => str_contains($sent->getOriginalMessage()->getSubject(), 'Deposit receipt'),
        );
        $this->assertNotNull($receipt);
        $this->assertCount(2, $receipt->getOriginalMessage()->getAttachments());
    }

    public function test_the_return_page_lists_a_receipt_for_each_child(): void
    {
        [$user, $attempt] = $this->payAllDeposits();
        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();

        $this->actingAs($user)->getJson("/api/parent/payments/{$attempt->id}")->assertOk()
            ->assertJsonCount(2, 'deposit_receipts')
            ->assertJsonPath('deposit_receipts.0.student_name', 'Ali')
            ->assertJsonPath('deposit_receipts.1.student_name', 'Aisyah');
    }

    public function test_asking_to_pay_twice_reuses_the_open_bill(): void
    {
        [$user, $attempt] = $this->payAllDeposits();

        $again = $this->actingAs($user)->postJson('/api/parent/student-applications/deposit')->assertOk();

        $this->assertSame($attempt->id, $again->json('id'));
        $this->assertSame(1, PaymentAttempt::count());
    }

    public function test_nothing_is_left_to_pay_once_every_deposit_is_paid(): void
    {
        [$user, $attempt] = $this->payAllDeposits();
        $this->postJson('/api/webhooks/billplz', $this->paidCallback($attempt))->assertOk();

        $this->actingAs($user)->postJson('/api/parent/student-applications/deposit')->assertStatus(422);
    }

    public function test_a_parent_cannot_pay_the_deposit_of_another_parents_child(): void
    {
        Http::fake();
        $tenant = $this->operator(deposit: true);
        [, $owner] = $this->createParent($tenant);
        [$stranger] = $this->createParent($tenant);
        $application = StudentApplication::factory()->create([
            'tenant_id' => $tenant->id,
            'parent_id' => $owner->id,
            'deposit_status' => 'unpaid',
            'deposit_amount' => 50,
        ]);

        $this->actingAs($stranger)
            ->postJson('/api/parent/student-applications/deposit', ['application_ids' => [$application->id]])
            ->assertStatus(422);
        $this->actingAs($stranger)->postJson("/api/parent/student-applications/{$application->id}/deposit")->assertNotFound();

        Http::assertNothingSent();
    }

    // ---- approving carries the details over ----

    public function test_approving_gives_the_student_the_childs_ic_and_sex(): void
    {
        $tenant = $this->operator();
        // Last digit even: a girl.
        $this->register([$this->child(['ic_number' => '150101-01-1112'])])->assertCreated();
        $application = StudentApplication::firstOrFail();
        $route = Route::factory()->create(['tenant_id' => $tenant->id, 'base_monthly_fee' => 150]);

        $this->inNewBrowser()->actingAs($this->createOperatorAdmin($tenant))
            ->postJson("/api/operator/student-applications/{$application->id}/approve", ['route_id' => $route->id, 'school_name' => 'SK Demo'])
            ->assertOk();

        $student = Student::where('full_name', 'Ali')->firstOrFail();
        $this->assertSame('150101011112', $student->ic_number);
        $this->assertSame('female', $student->gender);
        $this->assertSame('2015-01-01', $student->date_of_birth->toDateString());
    }

    public function test_the_enroll_page_needs_the_ic_and_reads_the_rest_from_it(): void
    {
        $tenant = $this->operator();
        [$user] = $this->createParent($tenant);

        $this->actingAs($user)->postJson('/api/parent/student-applications', [
            'full_name' => 'Ali', 'school_name' => 'SK Demo', 'package_type' => 'return',
        ])->assertStatus(422)->assertJsonValidationErrors(['ic_number']);

        $this->actingAs($user)->postJson('/api/parent/student-applications', [
            'full_name' => 'Ali', 'ic_number' => '180304-01-1112', 'school_name' => 'SK Demo', 'package_type' => 'return',
        ])->assertCreated()->assertJsonPath('gender', 'female')->assertJsonPath('date_of_birth', '2018-03-04T00:00:00.000000Z');
    }
}
