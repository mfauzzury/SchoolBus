<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Browser safety headers on everything Laravel answers (the API, receipts, uploaded
 * pictures). The app's own pages are served by nginx, which sets the same headers
 * (see frontend/deploy/security-headers.conf).
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $headers = $response->headers;

        // Never guess a file's type: an uploaded "picture" is never run as a page or script.
        $headers->set('X-Content-Type-Options', 'nosniff');
        // No other website may show our responses inside a frame of its own.
        $headers->set('X-Frame-Options', 'DENY');
        // Other websites learn only our domain from a link, never a full address.
        $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');

        // Over HTTPS only: browsers then refuse plain HTTP to this site for a year.
        if ($request->isSecure()) {
            $headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        return $response;
    }
}
