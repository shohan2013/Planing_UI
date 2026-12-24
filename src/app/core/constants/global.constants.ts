export const GlobalConstant = {
  API_END_POINTS: {
    LOGIN: 'Login/Login',
    LOGOUT: 'Logout/Logout',
    PermissionByEnroll: 'Permission/menupermission',
    PermissionByType: 'Permission/permissionbytype',

    /*===========================MENU===================================== */
    Menu: 'Menu',
    getMenuById: 'Menu/menu',
    addMenu: 'Menu',
    updateMenu: 'Menu',
    deleteMenu: 'Menu',

    /*===========================SUB MENU===================================== */
    SubMenu: 'SubMenu',
    getSubMenuById: 'SubMenu/submenu',
    addSubMenu: 'SubMenu',
    updateSubMenu: 'SubMenu',
    deleteSubMenu: 'SubMenu',

    /*===========================MATRIX===================================== */
    ApproveMatrix: 'ApproveMatrix',
    ProvideApproveMatrix: 'ApproveMatrix/updateApproveMatrixPermission',
    ApproveMatrixGroup: 'ApprovalMatrixGroup',

    /*===========================REQUISITION===================================== */
    addRequisition: 'Requisition/save',
    getRequisition: 'Requisition',
    getRequisitionLines: 'Requisition/GetLinesByReqId',
    updateRequisition: 'Requisition/update', // edit header
    deleteRequisition: 'Requisition/Delete',

    SalesStockAssessment: 'Requisition/SalesStockAssessment',
    RequisitionItemMetrics: 'Requisition/ItemMetrics',

    //Edit Lines
    addRequisitionLines: 'Requisition/AddLines',
    updateRequisitionLine: 'Requisition/UpdateLine',
    deleteRequisitionLine: 'Requisition/DeleteLine',
    withdrawRequisitionLineRequest: 'Requisition/WithdrawLineRequest',
    // Change Request on line ( when header IsEditable = 0 )
    addRequisitionLineRequest: 'Requisition/AddLineRequest',
    changeRequisitionLineRequest: 'Requisition/ChangeLineRequest',
    getRequisitionLineHistory: 'Requisition/LineHistory',

    requisitionItemCount: 'Requisition/ItemCount',

    // ACRLBulkFilters: 'Requisition/ACRLBulkFilters',
    ACRLtilesSize: 'Requisition/ACRLtilesSize',
    ACRLtilesSubCategory: 'Requisition/ACRLtilesSubCategory',
    ItemDimentionGrade: 'Requisition/ItemDimentionGrade',
    bulkRequisitionItems: 'Requisition/BulkItems',

    /*===========================REQUISITION APPROVAL===================================== */
    RequisitionApproval: 'RequisitionApproval/GetData',
    RequisitionApprovalDetails: 'RequisitionApproval/GetDetails',
    //Line Request Approval
    acceptRequisitionLineRequest: 'RequisitionApproval/AcceptRequest',
    rejectRequisitionLineRequest: 'RequisitionApproval/RejectRequest',
    RequisitionSingleItemSearch: 'Requisition/ItemList',
    RequisitionNotificationEligibility:
      'RequisitionApproval/NotificationEligibility',
    RequisitionRequestNotifications:
      'RequisitionApproval/GetRequestNotifications',

    /*===========================COMMON===================================== */
    Common: 'Common',
    modules: 'Common/modules',
    menus: 'Common/menus',
    approvalgroups: 'Common/approvalgroups',
    units: 'Common/units',
    priority: 'Common/priorities',
    SubMenuList: 'Common/submenus',
    SubMenuListByMenuId: 'Common/submenusById',
    EnrollList: 'Common/enrolllist',
    ApproveMatrixGroupTypeList: 'Common/approvalmatrixgrouplist',
    SideBar: 'SideBar',
    UserMenuPermission: 'UserMenuPermission',
    Businesses: 'Common/BusinessList',
    warehousesList: 'Common/WarehouseList',
    ProductType: 'Common/ProductTypeList',
    getFGTypes: 'Common/FGTypes',
    LatestStockQty: 'Common/LatestStockQty',
    StockQuantity: 'Common/StockQty',
    SalesQuantity: 'Common/GetSalesQty',
    Item: 'Common/ItemList',
    UOM: 'Common/UOMList',
    PlannerUoM: 'Common/PlannerUoM',
    DocumentStatus: 'Common/DocumentStatusList',
    ProductionStepsForPlanning: 'Common/GetBusinessConfigure',
    Machine: 'Common/GetMachine',
    Recipe: 'Common/GetRecipe',
    PrePlannedRoute: 'Common/GetPrePlannedRoute',
    PrePlannedRouteSteps: 'Common/GetPrePlannedRouteSteps',
    Customers: 'Common/GetCustomerUnitWise',
    MachineUtilization: 'MachineDashboard/GetMachineUtilization',
    PlanningVsProductionDeliveryOrders: 'Common/GetDeliveryOrders',
    PlanningVsProductionPlans: 'Common/GetProductionPlans',
    PlanningVsProductionOverview: 'PlanningVsProduction/GetOverview',
    PlanningVsProductionOverviewTotals:
      'PlanningVsProduction/GetOverviewTotals',
    PlanningVsProductionOverviewItems: 'PlanningVsProduction/GetOverviewItems',
    PlanningVsProductionOverviewExport:
      'PlanningVsProduction/GetOverviewExport',
    WorkType: 'Common/WorkType',
    AcceptProcess: 'Common/AcceptProcess',
    RejectProcess: 'Common/RejectProcess',

    GetCustomerList: 'Common/GetCustomerList',

    //== Glass

    GetCOFThickness: 'Common/GetCOFThickness',
    GetCOFColor: 'Common/GetCOFColor',
    GetCOFTempItem: 'Common/GetCOFTempItem',

    /*===========================ROLE===================================== */

    activeRoles: 'Common/ActiveRoles',
    assignRole: 'Role/Assign',
    terminateRoleView: 'Role/TerminateView',
    terminateRole: 'Role/Terminate',
    getRolePermissions: 'RolePermission',
    rolePermissionMatrix: 'RolePermission/Matrix',
    viewRolePermission: 'RolePermission/View',
    addRolePermission: 'RolePermission',
    updateRolePermission: 'RolePermission',
    deleteRolePermission: 'RolePermission/Delete',

    /*==============================MasterConfiguration====================================*/
    MasterConfigurationFGs: 'MasterConfiguration/FGs',

    /*==============================BOM====================================*/
    addBoM: 'BoM/save',
    updateBoM: 'BoM/update',
    saveBoMLine: 'BoM/SaveLine',

    getBoMHeaders: 'BoM/GetData',
    getBoMLines: 'BoM/GetLines',

    deleteBoM: 'BoM/Delete',
    deleteBoMLine: 'BoM/DeleteLine',

    getBoMItems: 'BoM/GetItems',
    getProductionMaterialUoM: 'BoM/GetProductionMaterialUoM',

    /*==============================PLANNING====================================*/
    DeliveryOrders: 'SalesOrderLanding/',
    DeliveryOrderHeader: 'SalesOrderLanding/GetDOHeaderData',
    DeliveryOrderLine: 'SalesOrderLanding/GetDOLineData',
    MergeDOs: 'MergeDeliveryOrder/MergeDOs',
    MergePolicies: 'MergeDeliveryOrder/GetMergePolicies',
    MergePreview: 'MergeDeliveryOrder/PreviewMerge',
    MergedPlanning: 'MergedPlanning/GetAllData',
    MergedPlanningDetails: 'MergedPlanning/GetDataById',
    SavePlans: 'MergedPlanning/AddProductionPlan',
    PlanningHistory: 'PlanningHistory/GetAllData',
    PlanningHistoryDetails: 'PlanningHistory/GetDataById',
    UpdatePlan: 'PlanningHistory/UpdateProductionPlan',
    MachineJobs: 'MergedPlanning/GetMachineJobs',
    MachineSchedule: 'MergedPlanning/GetMachineSchedule',

    GetDynamicDODataTest: 'SalesOrderLanding/GetDynamicDODataTest',
    GetDynamicDOLineDataTest: 'SalesOrderLanding/GetDynamicDOLineDataTest',
    GetOrderLineWisePreview: 'SalesOrderLanding/GetOrderLineWisePreview',
  },

  /** SignalR hubs, relative to the API host (not under /api/). */
  HUBS: {
    PlanningVsProductionOverviewLive: 'hubs/planningVsProduction-overview-live',
    RequisitionNotifications: 'hubs/requisition-notifications',
  },
  URL: { API_URL: 'https://localhost:7111/api/' },
};
