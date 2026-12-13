import {Component, HostListener, OnInit, afterNextRender} from '@angular/core';
import {ThemeOptions} from '../../../theme-options';
import {Observable} from 'rxjs';
import { ConfigService } from '../../../ThemeOptions/store/config.service';
import { ConfigState } from '../../../ThemeOptions/store/config.state';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';

import { SideBarService } from 'src/app/core/services/SideBar/side-bar-service';
import { ISideBarMenu } from 'src/app/core/model/SideBar/SideBar';


import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, NgbModule, FontAwesomeModule],
  styles: [`
    /* Override the existing styles with important to ensure animation works */
    .vsm-dropdown {
      max-height: 0 !important;
      overflow: hidden !important;
      opacity: 0 !important;
      transition: max-height 0.3s ease-in-out, opacity 0.3s ease-in-out !important;
      position: relative !important;
    }
    
    .vsm-dropdown-show {
      max-height: 500px !important;
      opacity: 1 !important;
    }
    
    /* Arrow rotation - override existing transform */
    .vsm-item.has-sub .vsm-arrow {
      transition: transform 0.3s ease !important;
      transform: rotate(270deg) !important;  /* Point right */
    }
    
    .vsm-item.has-sub.vsm-open .vsm-arrow {
      transform: rotate(360deg) !important;  /* Point down */
    }

    .submenu-link { 
      display: flex !important;
      align-items: center !important;
    }

    .vsm-icon { /*menu Icons*/
      font-size: 18px !important;
      width: 20px !important;
      min-width: 20px !important;
    }


    .submenu-icon {
      position: static !important;
      display: inline-flex !important;
      align-items: center;
      justify-content: center;
      width: 20px;
      min-width: 20px;
      margin-right: 8px;
      font-size: 18px;
    }



  `]
})
export class SidebarComponent implements OnInit {
  public extraParameter: string | undefined;
  public openMenus: string[] = [];


  public sideBarMenus: ISideBarMenu[] = [];
  
  // Supported menu types: dashboardsMenu, pagesMenu, elementsMenu, componentsMenu, 
  // tablesMenu, formsMenu, chartsMenu, widgetsMenu

  public config$: Observable<ConfigState>;

  constructor(
    public globals: ThemeOptions,
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private configService: ConfigService,
    private sideBarService: SideBarService
  ) 
  {
    this.config$ = this.configService.config$;

    afterNextRender(() => {
      this.innerWidth = window.innerWidth;
      if (this.innerWidth < 1200) {
        this.globals.toggleSidebar.set(true);
      }
    });
  }

  private newInnerWidth = 0;
  private innerWidth = 0;
  activeId = 'dashboardsMenu';

  toggleSidebar() {
    this.globals.toggleSidebar.set(!this.globals.toggleSidebar());
    if (this.globals.toggleSidebar()) {
      this.globals.sidebarHover.set(false);
    }
  }

  onSidebarMouseEnter() {
    console.log("Hello world!");
    if (this.globals.toggleSidebar()) {
      this.globals.sidebarHover.set(true);
    }
  }

  onSidebarMouseLeave() {
    if (this.globals.toggleSidebar()) {
      this.globals.sidebarHover.set(false);
    }
  }

  // ngOnInit() {
  //   // Get the extraParameter from the route to determine which menu should be open
  //   this.extraParameter = this.activatedRoute.snapshot.firstChild?.data['extraParameter'];

  //   // Initialize open menus based on current route
  //   if (this.extraParameter) {
  //     this.openMenus = [this.extraParameter];
  //   }
  // }


  ngOnInit(): void {
  this.extraParameter =
    this.activatedRoute.snapshot.firstChild?.data['extraParameter'];

  if (this.extraParameter) {
    this.openMenus = [this.extraParameter];
  }

  this.getSideBarData();
}



getSideBarData(): void {
  const enroll = Number(localStorage.getItem('Enroll'));

  if (!enroll) {
    this.sideBarMenus = [];
    return;
  }

  this.sideBarService.GetSideBarData(enroll).subscribe({
    next: (data) => {
      this.sideBarMenus = data;
      console.log('Sidebar API response:', this.sideBarMenus);
    },
    error: (error) => {
      console.log('Sidebar data error:', error);
      this.sideBarMenus = [];
    }
  });
}






  toggleSubmenu(menuId: string) {
    // Toggle submenu: close if open, open if closed (and close all others)
    const index = this.openMenus.indexOf(menuId);
    if (index > -1) {
      this.openMenus.splice(index, 1);
    } else {
      this.openMenus = [menuId]; // Close others and open this one
    }
  }

  // onNavigate() {
  //   if (window.innerWidth < 1200) {
  //     this.globals.toggleSidebarMobile.set(true);
  //     this.globals.sidebarHover.set(false);
  //   }
  // }
  // onNavigate() {
  //   this.globals.toggleSidebarMobile.set(false);
  //   this.globals.sidebarHover.set(false);
  // }

  selectedReportSubMenuId: number | null = null;

  onNavigate(subMenuId?: number) {
    this.selectedReportSubMenuId = subMenuId ?? null;
    this.globals.toggleSidebarMobile.set(false);
    this.globals.sidebarHover.set(false);
  }
  openReport(subMenuId: number, subMenuName: string, event: MouseEvent): void {
    event.preventDefault();
    this.onNavigate(subMenuId);
    void this.router.navigate(['/report'], {
      state: { subMenuId, subMenuName },
      onSameUrlNavigation: 'reload',
    });
  }


  @HostListener('window:resize', ['$event'])
  onResize(event: Event) {
    this.newInnerWidth = (event.target as Window).innerWidth;
    this.globals.toggleSidebar.set(this.newInnerWidth < 1200);
  }
}
