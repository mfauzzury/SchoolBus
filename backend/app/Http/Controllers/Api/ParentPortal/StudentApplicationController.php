<?php

namespace App\Http\Controllers\Api\ParentPortal;

use App\Http\Controllers\Concerns\GeneratesReceipts;
use App\Http\Controllers\Controller;
use App\Models\StudentApplication;
use App\Services\StudentApplicationIntake;
use Illuminate\Http\Request;

class StudentApplicationController extends Controller
{
    use GeneratesReceipts;

    public function index(Request $request)
    {
        return $request->user()->parentProfile
            ->studentApplications()
            ->latest()
            ->get();
    }

    public function store(Request $request, StudentApplicationIntake $intake)
    {
        $data = $request->validate([
            ...StudentApplicationIntake::rules($request->user()->busOperator),
            'parent_note' => 'nullable|string|max:1000',
        ]);

        $application = $intake->submit(
            $request->user()->parentProfile,
            $request->user()->busOperator,
            $data,
            $data['parent_note'] ?? null,
        );

        return response()->json($application, 201);
    }

    /** The receipt for a deposit the parent paid on their own application. */
    public function depositReceipt(Request $request, StudentApplication $studentApplication)
    {
        abort_unless($studentApplication->parent_id === $request->user()->parentProfile->id, 404);

        return $this->depositReceiptResponse($studentApplication);
    }
}
