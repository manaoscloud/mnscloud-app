import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

import { captureGedSigningToken } from './app/shared/ged/signing-token';

// The signing link keeps its token in the fragment: take it before anything can log the URL.
captureGedSigningToken();

// Bootstrap 100% SPA (sem hydration)
bootstrapApplication(App, appConfig)
  .catch(err => console.error(err));