import { DynamicColumnDisplay } from '../Common/DynamicResponseSet/dynamic-column-display.model';

export const SALES_ORDER_LINE_COLUMNS = [

  // PK
  { key: 'ID', label: '' },

  // DO, REQ and COF
  { key: 'ERPSOID', label: '' },
  // { key: 'Code', label: 'Code' },
  { key: 'ProductTypeId', label: '' },
  { key: 'ProductType', label: 'Product Type' },
  { key: 'ProductId', label: '' },
  { key: 'ProductName', label: 'Product' },
  { key: 'SizeId', label: '' },
  { key: 'Size', label: 'Size' },
  { key: 'ThicknessId', label: '' },
  { key: 'ThicknessName', label: 'Thickness' },
  { key: 'UomID', label: '' },
  { key: 'Uom', label: 'UOM' },
  { key: 'Quantity', label: 'Quantity' },
  { key: 'PriorityId', label: '' },
  { key: 'PriorityName', label: 'Priority' },
  { key: 'CustomerID', label: '' },
  // { key: 'PresentStock', label: 'Present Stock' },
  // { key: 'LastPrice', label: 'Last Price' },


  //COF
  /*
  { key: 'intID', label: '' },
  { key: 'intCofID', label: '' },
  { key: 'intProductID', label: '' },
  { key: 'intCategoryID', label: '' },
  { key: 'intColorID', label: '' },
  { key: 'intThicknessID', label: 'Thickness ID' },
  { key: 'intTempItemID', label: '' },
  { key: 'decActualWidthInch', label: 'Actual Width (inch)' },
  { key: 'decActualWidthSoot', label: 'Actual Width (soot)' },
  { key: 'decActualHeightInch', label: 'Actual Height (inch)' },
  { key: 'decActualHeightSoot', label: 'Actual Height (soot)' },
  { key: 'decActualSizeWidthMM', label: 'Actual Width (mm)' },
  { key: 'decActualSizeHeightMM', label: 'Actual Height (mm)' },
  { key: 'decActualSFT', label: 'Actual SFT' },
  { key: 'decActualWeightKG', label: 'Actual Weight (kg)' },
  { key: 'decStandardSFT', label: 'Standard SFT' },
  { key: 'decStandardWeightKG', label: 'Standard Weight (kg)' },
  { key: 'intPCS', label: 'Pieces' },
  { key: 'intDistributionPCS', label: 'Distribution Pieces' },
  { key: 'intProductionPCS', label: 'Production Pieces' },
  { key: 'intDelQty', label: 'Delivered Quantity' },
  { key: 'decHandleInch', label: 'Handle (inch)' },
  { key: 'decHandleMM', label: 'Handle (mm)' },
  { key: 'decGlassAmount', label: 'Glass Amount' },
  { key: 'isTempered', label: 'Tempered' },
  { key: 'decTemperedAmount', label: 'Tempered Amount' },
  { key: 'isDoubleGlazing', label: 'Double Glazing' },
  { key: 'decDoubleGlazingSFT', label: 'Double Glazing SFT' },
  { key: 'decDoubleGlazingCharge', label: 'Double Glazing Charge' },
  { key: 'isCuttingCharge', label: 'Cutting Charge Applied' },
  { key: 'decCuttingCharge', label: 'Cutting Charge' },
  { key: 'isSheetCuttingCharge', label: 'Sheet Cutting Charge Applied' },
  { key: 'decSheetCuttingCharge', label: 'Sheet Cutting Charge' },
  { key: 'isHole', label: 'Has Hole' },
  { key: 'intHoleSize', label: 'Hole Size' },
  { key: 'intQty', label: 'Quantity' },
  { key: 'decHoleCharge', label: 'Hole Charge' },
  { key: 'decTotalCharge', label: 'Total Charge' },
  { key: 'isEdging', label: 'Edging' },
  { key: 'decEdgingCharge', label: 'Edging Charge' },
  { key: 'isOgeeCharge', label: 'Ogee Charge Applied' },
  { key: 'decOgeeCharge', label: 'Ogee Charge' },
  { key: 'decPCTotalAmount', label: 'PC Total Amount' },
  { key: 'decRowTotalAmount', label: 'Row Total Amount' },
  { key: 'strRemarksProduction', label: 'Production Remarks' },
  { key: 'strRemarksDistribution', label: 'Distribution Remarks' },
  { key: 'strFile', label: 'File' },
  { key: 'ysnCofCompleted', label: 'COF Completed' },
  { key: 'intProductionQtyInsertedBy', label: '' },
  { key: 'dteProductionInsertionDate', label: 'Production Insertion Date' },
  { key: 'intDistributionQtyInsertedBy', label: '' },
  { key: 'dteDistributionInsertionDate', label: 'Distribution Insertion Date' },
  { key: 'ysnLockProduction', label: 'Production Locked' },
  { key: 'ysnLockDistribution', label: 'Distribution Locked' },
  { key: 'ysnActive', label: 'Active' },
  { key: 'dteCreatedDate', label: 'Created Date' },
  { key: 'intDeletedBy', label: '' },
  { key: 'dteDeteleDate', label: 'Deleted Date' }
   */
] as const satisfies readonly DynamicColumnDisplay[];





export const SALES_ORDER_HEADER_COLUMNS = [
  { key: 'SOID', label: '' }, // row ID PK

  { key: 'DOCode', label: 'DO Code' },
  { key: 'REQCode', label: 'Requisition Code' },
  { key: 'COFCode', label: 'COF Code' },
  
  { key: 'CreatedDate', label: 'Created Date' },
  { key: 'UnitID', label: '' },
  { key: 'Unit', label: 'Unit' },
  { key: 'BusinessID', label: '' },
  { key: 'Business', label: 'Business' },
  { key: 'CustomerID', label: '' },
  { key: 'CustomerName', label: 'Customer Name' },
  { key: 'TotalQuantity', label: 'Total Quantity' },
  { key: 'ReqDeliveryDate', label: 'Request Delivery Date' },
] as const satisfies readonly DynamicColumnDisplay[];