import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { homeRouteForRole } from './utils/homeRoute'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ExecutiveDashboard from './pages/ExecutiveDashboard'
import Chat from './pages/Chat'
import Notices from './pages/Notices'
import StaffPage from './pages/Staff'
import Employees from './pages/Employees'
import KeyAccounts from './pages/KeyAccounts'
import KeyAccountManage from './pages/KeyAccountManage'
import Clients from './pages/Clients'
import ClientForm from './pages/ClientForm'
import ClientDetails from './pages/ClientDetails'
import PartCategories from './pages/PartCategories'
import PartDetails from './pages/PartDetails'
import Vendors from './pages/Vendors'
import VendorLedger from './pages/VendorLedger'
import PurchaseOrders from './pages/PurchaseOrders'
import NewPurchaseOrder from './pages/NewPurchaseOrder'
import AddVehicle from './pages/AddVehicle'
import EditVehicle from './pages/EditVehicle'
import VehicleDetails from './pages/VehicleDetails'
import InspectionDetails from './pages/InspectionDetails'
import InspectionForm from './pages/InspectionForm'
import ChecklistTemplates from './pages/ChecklistTemplates'
import Vehicles from './pages/Vehicles'
import ExternalVehicles from './pages/ExternalVehicles'
import SalesDailyGraph from './pages/SalesDailyGraph'
import ExternalVehicleOwners from './pages/ExternalVehicleOwners'
import ExternalVehicleOwnerDetails from './pages/ExternalVehicleOwnerDetails'
import Parts from './pages/Parts'
import Services from './pages/Services'
import Stores from './pages/Stores'
import Categories from './pages/Categories'
import Regions from './pages/Regions'
import Stations from './pages/Stations'
import FuelPrices from './pages/FuelPrices'
import Inventory from './pages/Inventory'
import InventoryReport from './pages/InventoryReport'
import LpgInventory from './pages/LpgInventory'
import StationLpgLedger from './pages/StationLpgLedger'
import StationExpenses from './pages/StationExpenses'
import PostSale from './pages/PostSale'
import KeyAccountLedgerReport from './pages/KeyAccountLedgerReport'
import SalesReport from './pages/SalesReport'
import SalesSummaryReport from './pages/SalesSummaryReport'
import StationSalesDetail from './pages/StationSalesDetail'
import StationDaySales from './pages/StationDaySales'
import StationVarianceReport from './pages/StationVarianceReport'
import WeeklySalesReport from './pages/WeeklySalesReport'
import VehicleFuelReport from './pages/VehicleFuelReport'
import Conversion from './pages/Conversion'
import JobCards from './pages/JobCards'
import JobCardForm from './pages/JobCardForm'
import JobCardInvoice from './pages/JobCardInvoice'
import Invoices from './pages/Invoices'
import Payments from './pages/Payments'
import ProfitLoss from './pages/ProfitLoss'
import Quotations from './pages/Quotations'
import Accounts from './pages/Accounts'
import Calendar from './pages/Calendar'
import Attendance from './pages/Attendance'
import WorkingDays from './pages/WorkingDays'
import HrDashboard from './pages/HrDashboard'
import Leaves from './pages/Leaves'
import LeaveTypes from './pages/LeaveTypes'
import WorkCalendar from './pages/WorkCalendar'
import EmployeeDocuments from './pages/EmployeeDocuments'
import StaffNotices from './pages/StaffNotices'
import Contracts from './pages/Contracts'
import LeaveReport from './pages/LeaveReport'
import Layout from './components/Layout'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth()
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    )
  }
  
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />
}

function AppContent() {
  const { isAuthenticated, loading, user } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  const homeRoute = homeRouteForRole(user?.role)

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={homeRoute} replace /> : <Login />}
      />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Layout>
              <Routes>
                <Route path="/" element={<Navigate to={homeRoute} replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/executive-dashboard" element={<ExecutiveDashboard />} />
                <Route path="/categories" element={<Categories />} />
                <Route path="/regions" element={<Regions />} />
                <Route path="/stations" element={<Stations />} />
                <Route path="/stations/:stationId/fuel-prices" element={<FuelPrices />} />
                <Route path="/inventory" element={<Inventory />} />
                <Route path="/part-categories" element={<PartCategories />} />
                <Route path="/inventory/:partId" element={<PartDetails />} />
                <Route path="/vendors" element={<Vendors />} />
                <Route path="/vendors/:vendorId/ledger" element={<VendorLedger />} />
                <Route path="/purchase-orders" element={<PurchaseOrders />} />
                <Route path="/purchase-orders/new" element={<NewPurchaseOrder />} />
                <Route path="/inventory/report" element={<InventoryReport />} />
                <Route path="/inventory/lpg" element={<LpgInventory />} />
                <Route path="/inventory/lpg/:stationId" element={<StationLpgLedger />} />
                <Route path="/station-expenses" element={<StationExpenses />} />
                <Route path="/sales/post" element={<PostSale />} />
                <Route path="/sales/report" element={<SalesReport />} />
                <Route path="/sales/report/daily" element={<SalesDailyGraph />} />
                <Route path="/sales/report/summary" element={<SalesSummaryReport />} />
                <Route path="/sales/report/summary/:stationId" element={<StationSalesDetail />} />
                <Route path="/sales/report/summary/:stationId/day/:date" element={<StationDaySales />} />
                <Route path="/sales/report/summary/:stationId/variance-report" element={<StationVarianceReport />} />
                <Route path="/sales/report/weekly" element={<WeeklySalesReport />} />
                <Route path="/sales/report/fuel" element={<VehicleFuelReport />} />
                <Route path="/conversion" element={<Conversion />} />
                <Route path="/calendar" element={<Calendar />} />
                <Route path="/attendance" element={<Attendance />} />
                <Route path="/working-days" element={<WorkingDays />} />
                <Route path="/hr" element={<HrDashboard />} />
                <Route path="/leaves" element={<Leaves />} />
                <Route path="/leave-types" element={<LeaveTypes />} />
                <Route path="/work-calendar" element={<WorkCalendar />} />
                <Route path="/employee-documents" element={<EmployeeDocuments />} />
                <Route path="/staff-notices" element={<StaffNotices />} />
                <Route path="/contracts" element={<Contracts />} />
                <Route path="/leaves/report" element={<LeaveReport />} />
                <Route path="/key-accounts/ledger" element={<KeyAccountLedgerReport />} />
               <Route path="/staff" element={<StaffPage />} />
                <Route path="/employees" element={<Employees />} />
                <Route path="/key-accounts" element={<KeyAccounts />} />
                <Route path="/key-accounts/:id/manage" element={<KeyAccountManage />} />
                <Route path="/clients" element={<Clients />} />
                <Route path="/clients/new" element={<ClientForm />} />
                <Route path="/clients/:clientId/edit" element={<ClientForm />} />
                <Route path="/clients/:clientId" element={<ClientDetails />} />
                <Route path="/clients/:clientId/vehicles/new" element={<AddVehicle />} />
                <Route path="/clients/:clientId/vehicles/:vehicleId/edit" element={<EditVehicle />} />
                <Route path="/clients/:clientId/vehicles/:vehicleId" element={<VehicleDetails />} />
                <Route path="/checklist-templates" element={<ChecklistTemplates />} />
                <Route path="/inspections/new" element={<InspectionForm />} />
                <Route path="/inspections/:templateId/edit" element={<InspectionForm />} />
                <Route path="/clients/:clientId/vehicles/:vehicleId/inspections/:inspectionId" element={<InspectionDetails />} />
                <Route path="/vehicles" element={<Vehicles />} />
                <Route path="/vehicles/new" element={<AddVehicle />} />
                <Route path="/external-vehicles" element={<ExternalVehicles />} />
                <Route path="/external-vehicles/owners" element={<ExternalVehicleOwners />} />
                <Route path="/external-vehicles/owners/:ownerId" element={<ExternalVehicleOwnerDetails />} />
                <Route path="/parts" element={<Parts />} />
                <Route path="/services" element={<Services />} />
                <Route path="/job-cards" element={<JobCards />} />
                <Route path="/job-cards/new" element={<JobCardForm />} />
                <Route path="/job-cards/:id" element={<JobCardForm />} />
                <Route path="/job-cards/:id/invoice" element={<JobCardInvoice />} />
                <Route path="/invoices" element={<Invoices />} />
                <Route path="/payments" element={<Payments />} />
                <Route path="/accounts/profit-loss" element={<ProfitLoss />} />
                <Route path="/quotations" element={<Quotations />} />
                <Route path="/accounts" element={<Accounts />} />
                <Route path="/stores" element={<Stores />} />
                <Route path="/chat" element={<Chat />} />
                <Route path="/notices" element={<Notices />} />
              </Routes>
            </Layout>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </Router>
  )
}

export default App
