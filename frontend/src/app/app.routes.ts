import { Routes } from '@angular/router';

const classic = () => import('./pages/classic.page').then(m => m.ClassicPage);

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  // pages of the original app, shown inside the site
  { path: 'home', title: 'GRAMMIND', data: { page: 'home' }, loadComponent: classic },
  { path: 'plan', title: 'Plan my business - GRAMMIND', data: { page: 'advisory' }, loadComponent: classic },
  { path: 'passport', title: 'Business passport - GRAMMIND', data: { page: 'passport' }, loadComponent: classic },
  { path: 'start/business', title: 'Get started - GRAMMIND', data: { page: 'startbiz' }, loadComponent: classic },
  { path: 'start/investor', title: 'Get started - GRAMMIND', data: { page: 'startinv' }, loadComponent: classic },
  // marketplace and insight pages
  { path: 'market', title: 'Marketplace - GRAMMIND', loadComponent: () => import('./pages/market.page').then(m => m.MarketPage) },
  { path: 'schemes', title: 'Scheme matcher - GRAMMIND', loadComponent: () => import('./pages/schemes.page').then(m => m.SchemesPage) },
  { path: 'regions', title: 'Regions - GRAMMIND', loadComponent: () => import('./pages/regions.page').then(m => m.RegionsPage) },
  { path: 'interests', title: 'Interest tracker - GRAMMIND', loadComponent: () => import('./pages/interests.page').then(m => m.InterestsPage) },
  { path: 'shortlist', title: 'Shortlist - GRAMMIND', loadComponent: () => import('./pages/shortlist.page').then(m => m.ShortlistPage) },
  { path: 'compare', title: 'Compare - GRAMMIND', loadComponent: () => import('./pages/compare.page').then(m => m.ComparePage) },
  { path: 'reports', title: 'Reports - GRAMMIND', loadComponent: () => import('./pages/reports.page').then(m => m.ReportsPage) },
  { path: 'account', title: 'My account - GRAMMIND', loadComponent: () => import('./pages/account.page').then(m => m.AccountPage) },
  // old links
  { path: 'classic', redirectTo: 'home' },
  { path: 'assistant', redirectTo: 'home' },
  { path: '**', redirectTo: 'home' },
];
