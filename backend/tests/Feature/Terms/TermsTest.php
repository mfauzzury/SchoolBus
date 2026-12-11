<?php

namespace Tests\Feature\Terms;

use App\Models\BusOperator;
use App\Models\OperatorTerm;
use App\Models\StudentApplication;
use App\Models\TermAcceptance;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesTestData;
use Tests\TestCase;

/** The operator's own terms & consent, accepted by the parent when they sign up. */
class TermsTest extends TestCase
{
    use CreatesTestData, RefreshDatabase;

    private ?string $emailToken = null;

    private function operator(string $code = '10000'): BusOperator
    {
        return $this->createTenant(['operator_code' => $code, 'company_name' => 'Sunrise Transport']);
    }

    private function body(array $overrides = []): array
    {
        return [
            'enabled' => true,
            'title' => 'Parent Service Agreement',
            'sections' => [
                ['title' => '1. Acceptance', 'body' => 'You accept this agreement before any deposit is paid.'],
                ['title' => '2. Deposit', 'body' => "A booking deposit secures the seat.\n- Kept separately\n- Not deducted from bills"],
            ],
            'consents' => [
                ['label' => 'I have read and agree to this agreement', 'required' => true],
                ['label' => 'I consent to emergency medical treatment', 'required' => true],
                ['label' => 'Photos may be used in marketing', 'required' => false],
            ],
            ...$overrides,
        ];
    }

    /** Writes a version straight to the database (no login), as if the operator had saved it earlier. */
    private function publish(BusOperator $tenant, array $overrides = []): void
    {
        $body = $this->body($overrides);
        $latest = $tenant->latestTerms();
        $same = $latest && $latest->title === $body['title'] && $latest->sections === $body['sections'] && $latest->consents === $body['consents'];

        if (! $same) {
            OperatorTerm::create([
                'tenant_id' => $tenant->id,
                'version' => ($latest?->version ?? 0) + 1,
                'title' => $body['title'],
                'sections' => $body['sections'],
                'consents' => $body['consents'],
                'published_at' => now(),
            ]);
        }

        $tenant->update(['terms_enabled' => $body['enabled']]);
    }

    private function register(string $code, array $overrides = [])
    {
        $this->ensureRole('parent');
        $this->emailToken ??= $this->verifyEmail('aminah@example.test');

        return $this->fromFrontend()->postJson("/api/register/{$code}", [
            'full_name' => 'Aminah',
            'phone' => '0123456789',
            'email' => 'aminah@example.test',
            'password' => 'password123',
            'email_token' => $this->emailToken,
            'children' => [[
                'full_name' => 'Ali',
                'ic_number' => '180304-01-1111',
                'school_name' => 'SK Demo',
                'package_type' => 'return',
            ]],
            ...$overrides,
        ]);
    }

    public function test_operator_admin_saves_terms_and_reads_them_back(): void
    {
        $tenant = $this->operator();
        $admin = $this->createOperatorAdmin($tenant);

        $this->actingAs($admin)->getJson('/api/operator/terms')
            ->assertOk()->assertJson(['enabled' => false, 'terms' => null]);

        $this->actingAs($admin)->putJson('/api/operator/terms', $this->body())
            ->assertOk()
            ->assertJsonPath('enabled', true)
            ->assertJsonPath('terms.version', 1)
            ->assertJsonPath('terms.title', 'Parent Service Agreement')
            ->assertJsonPath('terms.sections.1.title', '2. Deposit')
            ->assertJsonPath('terms.consents.2.required', false);

        $this->actingAs($admin)->getJson('/api/operator/terms')
            ->assertOk()->assertJsonPath('terms.version', 1)->assertJsonPath('enabled', true);
    }

    public function test_staff_can_read_but_not_change_the_terms(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $staff = $this->createOperatorStaff($tenant);

        $this->actingAs($staff)->getJson('/api/operator/terms')->assertOk()->assertJsonPath('terms.version', 1);
        $this->actingAs($staff)->putJson('/api/operator/terms', $this->body(['title' => 'Changed']))->assertForbidden();
    }

    public function test_saving_the_same_content_keeps_the_version_and_a_change_makes_a_new_one(): void
    {
        $tenant = $this->operator();
        $admin = $this->createOperatorAdmin($tenant);

        $this->actingAs($admin)->putJson('/api/operator/terms', $this->body());
        // Same words with stray spaces, only the switch changes: still version 1.
        $this->actingAs($admin)->putJson('/api/operator/terms', $this->body([
            'enabled' => false,
            'title' => '  Parent Service Agreement ',
        ]))->assertOk()->assertJsonPath('terms.version', 1)->assertJsonPath('enabled', false);
        $this->assertSame(1, OperatorTerm::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count());

        $changed = $this->body();
        $changed['sections'][0]['body'] = 'A new sentence.';
        $this->actingAs($admin)->putJson('/api/operator/terms', $changed)
            ->assertOk()->assertJsonPath('terms.version', 2);

        $this->assertSame(2, OperatorTerm::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count());
    }

    public function test_turning_terms_on_needs_at_least_one_section(): void
    {
        $admin = $this->createOperatorAdmin($this->operator());

        $this->actingAs($admin)->putJson('/api/operator/terms', $this->body(['sections' => [], 'enabled' => true]))
            ->assertStatus(422)->assertJsonValidationErrors('sections');
        $this->actingAs($admin)->putJson('/api/operator/terms', $this->body(['sections' => [['title' => '  ', 'body' => 'x']]]))
            ->assertStatus(422)->assertJsonValidationErrors('sections.0.title');
    }

    public function test_the_public_page_shows_terms_only_when_switched_on(): void
    {
        $tenant = $this->operator();

        $this->getJson('/api/register/10000')->assertOk()->assertJsonPath('terms', null);

        $this->publish($tenant);
        $this->getJson('/api/register/10000')->assertOk()
            ->assertJsonPath('terms.title', 'Parent Service Agreement')
            ->assertJsonPath('terms.sections.0.title', '1. Acceptance')
            ->assertJsonPath('terms.consents.0.required', true)
            ->assertJsonPath('terms.id', OperatorTerm::withoutGlobalScopes()->first()->id);

        $this->publish($tenant, ['enabled' => false]);
        $this->getJson('/api/register/10000')->assertOk()->assertJsonPath('terms', null);
    }

    public function test_signing_up_without_accepting_is_refused_and_creates_nothing(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $terms = OperatorTerm::withoutGlobalScopes()->first();

        // No terms_id at all.
        $this->register('10000')->assertStatus(422)->assertJsonPath('errors.terms_id.0', 'required');
        // A stale or foreign id.
        $this->register('10000', ['terms_id' => $terms->id + 99, 'terms_consents' => [0, 1]])
            ->assertStatus(422)->assertJsonPath('errors.terms_id.0', 'outdated');
        // A required box left empty (index 1).
        $this->register('10000', ['terms_id' => $terms->id, 'terms_consents' => [0]])
            ->assertStatus(422)->assertJsonPath('errors.terms_consents.0', 'required');
        $this->register('10000', ['terms_id' => $terms->id])
            ->assertStatus(422)->assertJsonPath('errors.terms_consents.0', 'required');

        $this->assertSame(0, User::where('email', 'aminah@example.test')->count());
        $this->assertSame(0, TermAcceptance::withoutGlobalScopes()->count());
        $this->assertSame(0, StudentApplication::withoutGlobalScopes()->count());
    }

    public function test_an_edit_while_the_parent_was_reading_makes_the_old_version_outdated(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $old = OperatorTerm::withoutGlobalScopes()->first();

        $changed = $this->body();
        $changed['title'] = 'Parent Service Agreement 2027';
        $this->publish($tenant, $changed);

        $this->register('10000', ['terms_id' => $old->id, 'terms_consents' => [0, 1]])
            ->assertStatus(422)->assertJsonPath('errors.terms_id.0', 'outdated');
    }

    public function test_signing_up_with_the_required_boxes_ticked_records_the_acceptance(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $terms = OperatorTerm::withoutGlobalScopes()->first();

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.9'])
            ->withHeader('User-Agent', 'TestBrowser/1.0')
            ->register('10000', ['terms_id' => $terms->id, 'terms_consents' => [0, 1]])
            ->assertCreated();

        $this->assertSame(1, TermAcceptance::withoutGlobalScopes()->count());
        $acceptance = TermAcceptance::withoutGlobalScopes()->first();
        $this->assertSame($tenant->id, $acceptance->tenant_id);
        $this->assertSame($terms->id, $acceptance->operator_term_id);
        $this->assertSame('203.0.113.9', $acceptance->ip_address);
        $this->assertSame('TestBrowser/1.0', $acceptance->user_agent);
        $this->assertNotNull($acceptance->accepted_at);
        $this->assertSame([
            ['label' => 'I have read and agree to this agreement', 'required' => true, 'accepted' => true],
            ['label' => 'I consent to emergency medical treatment', 'required' => true, 'accepted' => true],
            ['label' => 'Photos may be used in marketing', 'required' => false, 'accepted' => false],
        ], $acceptance->consents);
        $this->assertSame(User::where('email', 'aminah@example.test')->first()->parentProfile->id, $acceptance->parent_id);
    }

    public function test_ticking_the_optional_box_is_remembered(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $terms = OperatorTerm::withoutGlobalScopes()->first();

        $this->register('10000', ['terms_id' => $terms->id, 'terms_consents' => [0, 1, 2]])->assertCreated();

        $this->assertTrue(TermAcceptance::withoutGlobalScopes()->first()->consents[2]['accepted']);
    }

    public function test_an_operator_without_terms_signs_up_as_before(): void
    {
        $this->operator();

        $this->register('10000')->assertCreated();
        $this->assertSame(0, TermAcceptance::withoutGlobalScopes()->count());
    }

    public function test_switched_off_terms_are_not_asked_for(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant, ['enabled' => false]);

        $this->register('10000')->assertCreated();
        $this->assertSame(0, TermAcceptance::withoutGlobalScopes()->count());
    }

    public function test_another_operators_terms_never_leak(): void
    {
        $other = $this->operator('20000');
        $this->publish($other);
        $mine = $this->operator('10000');

        $this->getJson('/api/register/10000')->assertOk()->assertJsonPath('terms', null);
        // The other operator's version id is no use at this operator's sign-up page.
        $this->register('10000', ['terms_id' => OperatorTerm::withoutGlobalScopes()->first()->id, 'terms_consents' => [0, 1]])
            ->assertCreated();
        $this->assertSame(0, TermAcceptance::withoutGlobalScopes()->count());

        $this->inNewBrowser()->actingAs($this->createOperatorAdmin($mine))->getJson('/api/operator/terms')
            ->assertOk()->assertJsonPath('terms', null);
    }

    public function test_the_parent_can_read_what_they_accepted(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $terms = OperatorTerm::withoutGlobalScopes()->first();
        $this->register('10000', ['terms_id' => $terms->id, 'terms_consents' => [0, 1]])->assertCreated();

        $parent = User::where('email', 'aminah@example.test')->first();

        $this->actingAs($parent)->getJson('/api/parent/terms-acceptance')
            ->assertOk()
            ->assertJsonPath('terms.version', 1)
            ->assertJsonPath('terms.title', 'Parent Service Agreement')
            ->assertJsonPath('terms.sections.0.title', '1. Acceptance')
            ->assertJsonPath('consents.0.accepted', true)
            ->assertJsonPath('consents.2.accepted', false)
            ->assertJsonStructure(['accepted_at']);
    }

    public function test_a_parent_with_no_acceptance_gets_null(): void
    {
        [$parent] = $this->createParent($this->operator());

        $response = $this->actingAs($parent)->getJson('/api/parent/terms-acceptance')->assertOk();

        // The page checks for null; an empty object would look like an agreement and break it.
        $this->assertSame('null', $response->getContent());
    }

    public function test_the_operator_sees_what_the_parent_accepted_on_the_application(): void
    {
        $tenant = $this->operator();
        $this->publish($tenant);
        $terms = OperatorTerm::withoutGlobalScopes()->first();
        $this->register('10000', ['terms_id' => $terms->id, 'terms_consents' => [0, 1]])->assertCreated();
        $application = StudentApplication::withoutGlobalScopes()->first();

        $admin = $this->createOperatorAdmin($tenant);

        $this->inNewBrowser()->actingAs($admin)->getJson("/api/operator/student-applications/{$application->id}")
            ->assertOk()
            ->assertJsonPath('terms_acceptance.version', 1)
            ->assertJsonPath('terms_acceptance.title', 'Parent Service Agreement')
            ->assertJsonPath('terms_acceptance.consents.1.accepted', true)
            ->assertJsonStructure(['terms_acceptance' => ['accepted_at']]);
    }

    public function test_an_application_without_terms_has_a_null_acceptance(): void
    {
        $tenant = $this->operator();
        $this->register('10000')->assertCreated();
        $application = StudentApplication::withoutGlobalScopes()->first();

        $this->inNewBrowser()->actingAs($this->createOperatorAdmin($tenant))
            ->getJson("/api/operator/student-applications/{$application->id}")
            ->assertOk()->assertJsonPath('terms_acceptance', null);
    }
}
