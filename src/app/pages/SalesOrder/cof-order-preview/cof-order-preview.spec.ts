import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { provideToastr } from 'ngx-toastr';
import { COFOrderPreview } from './cof-order-preview';
import { IOrderLineWisePreviewRequest } from 'src/app/core/model/SalesOrder/sales-order-model';

describe('COFOrderPreview', () => {
  let http: HttpTestingController;
  let modal: NgbModal;

  const request: IOrderLineWisePreviewRequest = {
    workTypeId: 3,
    unitId: 121,
    businessId: 0,
    startDate: '2026-12-01',
    endDate: '',
    thicknessId: 0,
    colorId: 0,
    categoryId: 0,
    customerIds: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideToastr(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    modal = TestBed.inject(NgbModal);
  });

  afterEach(() => modal.dismissAll());

  it('calls GetOrderLineWisePreview when opened the way the page opens it', () => {
    const ref = modal.open(COFOrderPreview, { fullscreen: true, windowClass: 'fullscreen-modal' });
    ref.componentInstance.request = request;

    const req = http.expectOne((r) => r.url.endsWith('SalesOrderLanding/GetOrderLineWisePreview'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('startDate')).toBe('2026-12-01');
    expect(req.request.params.get('unitId')).toBe('121');
    expect(req.request.params.has('endDate')).toBeFalse();
    req.flush([]);
  });
});
