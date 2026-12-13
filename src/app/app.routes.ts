import { Routes } from '@angular/router';

import { BaseLayoutComponent } from './Layout/base-layout/base-layout.component';
import { PagesLayoutComponent } from './Layout/pages-layout/pages-layout.component';

// Import all components from barrel file
import {
  // Dashboard components
  AnalyticsComponent,

  // Elements components
  StandardComponent,
  DropdownsComponent,
  CardsComponent,
  ListGroupsComponent,
  TimelineComponent,
  IconsComponent,

  // Components
  AccordionsComponent,
  TabsComponent,
  CarouselComponent,
  ModalsComponent,
  ProgressBarComponent,
  TooltipsPopoversComponent,

  // Form components
  ControlsComponent,
  LayoutComponent,

  // Table components
  RegularComponent,
  TablesMainComponent,

  // Widget components
  ChartBoxes3Component,

  // User pages components
  ForgotPasswordBoxedComponent,
  LoginBoxedComponent,
  RegisterBoxedComponent,
  // Chart components
  ChartjsComponent,
} from './components.barrel';

import { permissionGuard } from 'src/app/core/guards/auth/permission.guard';

export const routes: Routes = [
  {
    path: '',
    component: BaseLayoutComponent,

    canActivateChild: [permissionGuard],

    children: [
      // Dashboards
      //{path: 'pages/login-boxed', component: LoginBoxedComponent, data: {extraParameter: ''}},
      { path: '', redirectTo: '/pages/login-boxed', pathMatch: 'full' },
      // {
      //   path: 'dashboards/analytics',
      //   redirectTo: 'requisition',
      //   pathMatch: 'full',
      //   // component: Requisition,
      //   // data: { extraParameter: 'dashboardsMenu' },
      // },
      // {
      //   path: '',
      //   component: AnalyticsComponent,
      //   data: { extraParameter: 'dashboardsMenu' },
      // },

      {
        path: 'permission-required',
        loadComponent: () =>
          import('./pages/permission-required/permission-required').then(
            (m) => m.PermissionRequired,
          ),
      },

      {
        path: 'roles',
        loadComponent: () =>
          import('./pages/Role/roles/roles').then((m) => m.Roles),
      },

      {
        path: 'permission',
        loadComponent: () =>
          import('./pages/Permission/permission/permission').then(
            (m) => m.Permission,
          ),
      },
      {
        path: 'groupassign',
        loadComponent: () =>
          import('./pages/ApprovalMatrix/CreateGroupAssign/group-assign/group-assign').then(
            (m) => m.GroupAssign,
          ),
      },

      {
        path: 'requisition',
        loadComponent: () =>
          import('./pages/Requisition/requisition').then((m) => m.Requisition),
      },
      {
        path: 'requisitionapproval',
        loadComponent: () =>
          import('./pages/RequisitionApproval/requisitionapproval').then((m) => m.RequisitionApproval),
      },
      {
        path: 'requisitionrequests',
        loadComponent: () => import('./pages/RequisitionApproval/RequisitionRequestComponents/requisition-requests.component')
          .then(m => m.RequisitionRequestsComponent),
      },
      {
        path: 'masterconfiguration',
        loadComponent: () =>
          import('./pages/MasterConfiguration/master-configuration').then((m) => m.MasterConfiguration),
      },
      
      {
        path: 'planning',
        loadComponent: () =>
          import('./pages/Planning/planning-landing').then((m) => m.Planning),
      },
      {
        path: 'machineDashboard',
        loadComponent: () =>
          import('./pages/Machine/machine-dashboard/machine-dashboard').then(
            (m) => m.MachineDashboard,
          ),
      },


      {
        path: 'qq',
        pathMatch: 'full',
        loadComponent: () =>
          import('./pages/MasterConfiguration/Test/bom-form-test').then(
            (m) => m.BomFormTest,
          ),
      },



      {
        path: 'PlanningVsProductionOverview',
        pathMatch: 'full',
        loadComponent: () =>
          import('./pages/planning-vs-production-overview/planning-vs-production-overview').then(
            (m) => m.PlanningVsProductionOverview,
          ),
      },

      
      // Elements
      {
        path: 'elements/buttons-standard',
        component: StandardComponent,
        data: { extraParameter: 'elementsMenu' },
      },
      {
        path: 'elements/dropdowns',
        component: DropdownsComponent,
        data: { extraParameter: 'elementsMenu' },
      },
      {
        path: 'elements/icons',
        component: IconsComponent,
        data: { extraParameter: 'elementsMenu' },
      },
      {
        path: 'elements/cards',
        component: CardsComponent,
        data: { extraParameter: 'elementsMenu' },
      },
      {
        path: 'elements/list-group',
        component: ListGroupsComponent,
        data: { extraParameter: 'elementsMenu' },
      },
      {
        path: 'elements/timeline',
        component: TimelineComponent,
        data: { extraParameter: 'elementsMenu' },
      },

      // Components
      {
        path: 'components/tabs',
        component: TabsComponent,
        data: { extraParameter: 'componentsMenu' },
      },
      {
        path: 'components/accordions',
        component: AccordionsComponent,
        data: { extraParameter: 'componentsMenu' },
      },
      {
        path: 'components/carousel',
        component: CarouselComponent,
        data: { extraParameter: 'componentsMenu' },
      },
      {
        path: 'components/modals',
        component: ModalsComponent,
        data: { extraParameter: 'componentsMenu' },
      },
      {
        path: 'components/progress-bar',
        component: ProgressBarComponent,
        data: { extraParameter: 'componentsMenu' },
      },
      {
        path: 'components/tooltips-popovers',
        component: TooltipsPopoversComponent,
        data: { extraParameter: 'componentsMenu' },
      },

      // Charts
      {
        path: 'charts/chartjs',
        component: ChartjsComponent,
        data: { extraParameter: 'chartsMenu' },
      },

      // Forms
      {
        path: 'forms/controls',
        component: ControlsComponent,
        data: { extraParameter: 'formsMenu' },
      },
      {
        path: 'forms/layouts',
        component: LayoutComponent,
        data: { extraParameter: 'formsMenu' },
      },

      // Tables
      {
        path: 'tables/regular',
        component: RegularComponent,
        data: { extraParameter: 'tablesMenu' },
      },
      {
        path: 'tables/bootstrap',
        component: TablesMainComponent,
        data: { extraParameter: 'tablesMenu' },
      },

      // Widgets
      {
        path: 'widgets/chart-boxes-3',
        component: ChartBoxes3Component,
        data: { extraParameter: 'widgetsMenu' },
      },
    ],
  },


 //////////////////////////////////////////////////////////////////////
  {
    path: 'report',
    component: BaseLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/Reports/report-viewer/report-viewer.component').then( (m) => m.ReportViewerComponent,),
      },
    ],
  },



  //////////////////////////////////////////////////////////////////////

  {
    path: '',
    component: PagesLayoutComponent,
    children: [
      // User Pages
      {
        path: 'pages/login-boxed',
        component: LoginBoxedComponent,
        data: { extraParameter: '' },
      },
      {
        path: 'pages/register-boxed',
        component: RegisterBoxedComponent,
        data: { extraParameter: '' },
      },
      {
        path: 'pages/forgot-password-boxed',
        component: ForgotPasswordBoxedComponent,
        data: { extraParameter: '' },
      },

      {
        path: 'pages/forgot-password-boxed',
        component: ForgotPasswordBoxedComponent,
        data: { extraParameter: '' },
      },
      
    ],
  },

  ////////////////////////////////////

  {
    // Documentation section — lazy-loaded so it stays out of the initial bundle
    path: 'docs',
    loadChildren: () => import('./docs/docs.routes').then((m) => m.DOCS_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
