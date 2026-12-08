<?php

namespace App\Http\Controllers\Api\ParentPortal;

use App\Http\Controllers\Controller;
use App\Models\TermAcceptance;
use Illuminate\Http\Request;

/** The terms the signed-in parent accepted when they signed up. */
class TermsAcceptanceController extends Controller
{
    public function show(Request $request)
    {
        $profile = $request->user()->parentProfile;

        $acceptance = $profile
            ? TermAcceptance::with('terms')->where('parent_id', $profile->id)->latest('accepted_at')->latest('id')->first()
            : null;

        if (! $acceptance || ! $acceptance->terms) {
            return response()->json(null);
        }

        $terms = $acceptance->terms;

        return response()->json([
            'accepted_at' => $acceptance->accepted_at,
            'terms' => [
                'id' => $terms->id,
                'version' => $terms->version,
                'title' => $terms->title,
                'sections' => $terms->sections,
            ],
            'consents' => $acceptance->consents,
        ]);
    }
}
