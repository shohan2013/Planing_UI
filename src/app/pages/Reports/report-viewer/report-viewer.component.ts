import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { CommonService } from 'src/app/core/services/Common/CommonService';

import { environment } from 'src/environments/environment';

@Component({
  selector: 'app-report-viewer',
  standalone: true,
  templateUrl: './report-viewer.component.html',
  styleUrls: ['./report-viewer.component.scss'],
})
export class ReportViewerComponent implements OnInit, OnDestroy {

  readonly showSeparateWindowButton = !environment.production;  


  private readonly router = inject(Router);
  private readonly commonService = inject(CommonService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly subscriptions = new Subscription();
  private activeSubMenuId: number | null = null;

  readonly loading = signal(true);
  readonly reportTitle = signal('REPORT VIEWER');
  readonly error = signal('');
  readonly reportUrl = signal('');
  readonly safeReportUrl = signal<SafeResourceUrl | null>(null);

  ngOnInit(): void {
    this.loadSelectedReport();

    this.subscriptions.add(
      this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => {
        if (this.router.url === '/report') {
          this.loadSelectedReport();
        }
      }),
    );
  }

  private loadSelectedReport(): void {
    const subMenuId = Number(history.state?.subMenuId);
    const subMenuName = String(history.state?.subMenuName ?? '').trim();
    const enroll = Number(localStorage.getItem('Enroll'));

    this.reportTitle.set(subMenuName ? `${subMenuName} View` : 'REPORT VIEWER');

    console.log('Report navigation:', { subMenuId, historyState: history.state });

    if (!Number.isInteger(subMenuId) || subMenuId <= 0 || !Number.isInteger(enroll) || enroll <= 0) {
      void this.router.navigate(['/pages/login-boxed']);
      return;
    }

    if (subMenuId === this.activeSubMenuId) return;
    this.activeSubMenuId = subMenuId;
    this.loading.set(true);
    this.error.set('');
    this.reportUrl.set('');
    this.safeReportUrl.set(null);

    this.subscriptions.add(
      this.commonService.GetAuthorizedReportUrl(subMenuId, enroll).subscribe({
        next: report => {
          if (this.activeSubMenuId !== subMenuId) return;

          const path = report.URL;
          if (!path || !path.startsWith('/') || path.startsWith('//')) {
            this.error.set('The report path is invalid.');
            this.loading.set(false);
            return;
          }

      // const url = `https://report.akijbashir.com/ReportServer/Pages/ReportViewer.aspx?${encodeURIComponent(path)}&rs:Command=Render&Enroll=${encodeURIComponent(enroll)}`;
          const url = `https://report.akijbashir.com/ReportServer/Pages/ReportViewer.aspx?${encodeURIComponent(path)}&rs:Command=Render&Enroll=${encodeURIComponent(enroll)}&rs:Embed=true&rc:LinkTarget=_self`;
          this.reportUrl.set(url);
          this.safeReportUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
          this.loading.set(false);
        },
        error: response => {
          if (this.activeSubMenuId !== subMenuId) return;
          this.error.set(response.status === 403
            ? 'You do not have permission to view this report.'
            : response.status === 404
              ? 'This report is not configured.'
              : 'Could not load the report.');
          this.loading.set(false);
        },
      }),
    );
  }

  openSeparateWindow(): void {
    const url = this.reportUrl();
    if (url) {
      window.open(url, '_blank', 'width=1100,height=750,resizable=yes,scrollbars=yes');
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}