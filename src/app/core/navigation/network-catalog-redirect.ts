import { inject } from '@angular/core';
import { Router, type RedirectFunction } from '@angular/router';

/** Compatibility URLs retain the operator's search and fragment in the canonical route. */
export function networkCatalogRedirect(path: string): RedirectFunction {
  return ({ queryParams, fragment }) =>
    inject(Router).createUrlTree([path], { queryParams, fragment: fragment ?? undefined });
}
