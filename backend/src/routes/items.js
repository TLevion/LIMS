const express = require('express');
const router = express.Router();

// 🌟 UPDATE: Pull your deletion function out of the itemsController alongside the rest
const { 
  createItem, 
  getItemByBarcode,  
  getItemByPartNumber,
  getLocationTree,       
  createLocation,        
  getLocationsManifest,  
  searchInventory, 
  deleteLocation,
  logStockMovement,
  getDashboardReport,
  checkoutCartItems,
  getUserCustody,
  deleteItem // 🌟 ADDED THIS IMPORT RIGHT HERE
} = require('../controllers/itemsController');

// Import your protective middleware string consistently
const { protect } = require('../middleware/auth'); 
const { authorize } = require('../middleware/rbac');

// ==========================================
// 1. GLOBAL PROTECTION LAYER
// ==========================================
router.use(protect); 

// ==========================================
// 2. ACTIVE SYSTEM CUSTODY MANIFESTS
// ==========================================
router.get('/custody', getUserCustody); 

// ==========================================
// 3. STORAGE GRID & LOCATION ARCHITECTURE
// ==========================================
router.get('/locations/tree', getLocationTree);
router.get('/locations/manifest', authorize('Admin', 'Manager'), getLocationsManifest);
router.post('/locations', authorize('Admin', 'Manager'), createLocation);
router.delete('/locations/:id', authorize('Admin', 'Manager'), deleteLocation);

// ==========================================
// 4. REPORTING & ANALYTICS ENDPOINTS
// ==========================================
router.get('/metrics/dashboard', authorize('Admin', 'Manager'), getDashboardReport);

// ==========================================
// 5. CORE BARCODE & MOVEMENT UTILITIES
// ==========================================
router.get('/scan/:barcode', authorize('Admin', 'Manager', 'Technician'), getItemByBarcode);
router.post('/movement', authorize('Admin', 'Manager', 'Technician'), logStockMovement);

// 🛒 CART CHECKOUT ENDPOINT
router.post('/cart/checkout', authorize('Admin', 'Manager', 'Technician'), checkoutCartItems);

// ==========================================
// 6. CRUD MUTATIONS, SEARCH, & LOOKUPS
// ==========================================
router.post('/', authorize('Admin', 'Manager'), createItem); 
router.get('/search', authorize('Admin', 'Manager', 'Technician'), searchInventory);

// 🌟 ADDED THIS NEW METHOD HERE TO UNBLOCK FRONTEND PURGES
// Only Admins or Managers should be allowed to delete a tracker setup!
router.delete('/:id', authorize('Admin', 'Manager'), deleteItem);

// Dynamic variable matches stay at the bottom of the stack list
router.get('/:part_number', authorize('Admin', 'Manager', 'Technician'), getItemByPartNumber);

module.exports = router;