<?php

namespace App\Http\Controllers\Api\Operator;

use App\Http\Controllers\Controller;
use App\Models\BusOperator;
use App\Models\OperatorTerm;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** The terms & consent the operator asks parents to accept when they sign up. */
class TermsController extends Controller
{
    public function show(Request $request)
    {
        return $this->payload($request->user()->busOperator);
    }

    public function update(Request $request)
    {
        $operator = $request->user()->busOperator;

        $data = $request->validate([
            'enabled' => 'required|boolean',
            'title' => 'required|string|min:1|max:200',
            'sections' => 'required|array|min:1|max:40',
            'sections.*.title' => 'required|string|min:1|max:200',
            'sections.*.body' => 'required|string|min:1|max:10000',
            'consents' => 'present|array|max:10',
            'consents.*.label' => 'required|string|min:1|max:400',
            'consents.*.required' => 'required|boolean',
        ]);

        $title = trim($data['title']);
        $sections = collect($data['sections'])
            ->map(fn ($s) => ['title' => trim($s['title']), 'body' => trim($s['body'])])
            ->values()->all();
        $consents = collect($data['consents'])
            ->map(fn ($c) => ['label' => trim($c['label']), 'required' => (bool) $c['required']])
            ->values()->all();

        foreach ($sections as $section) {
            if ($section['title'] === '' || $section['body'] === '') {
                throw ValidationException::withMessages(['sections' => 'Every section needs a title and some text.']);
            }
        }

        if ($data['enabled'] && $sections === []) {
            throw ValidationException::withMessages(['sections' => 'Add at least one section before turning the terms on.']);
        }

        $latest = $operator->latestTerms();
        $unchanged = $latest
            && $latest->title === $title
            && $latest->sections === $sections
            && $latest->consents === $consents;

        // An edit never changes what earlier parents accepted: it becomes the next version, for new sign-ups.
        if (! $unchanged) {
            OperatorTerm::create([
                'tenant_id' => $operator->id,
                'version' => ($latest?->version ?? 0) + 1,
                'title' => $title,
                'sections' => $sections,
                'consents' => $consents,
                'published_at' => now(),
            ]);
        }

        $operator->update(['terms_enabled' => $data['enabled']]);

        return $this->payload($operator->fresh());
    }

    private function payload(BusOperator $operator): array
    {
        $terms = $operator->latestTerms();

        return [
            'enabled' => (bool) $operator->terms_enabled,
            'terms' => $terms ? [
                'id' => $terms->id,
                'version' => $terms->version,
                'title' => $terms->title,
                'sections' => $terms->sections,
                'consents' => $terms->consents,
                'published_at' => $terms->published_at,
            ] : null,
            // Shown under the editor: saving a change never alters what parents already accepted.
            'note' => 'Changes apply to parents who sign up from now on. Parents who already signed up keep the version they accepted.',
        ];
    }
}
