const locationService = require('../services/locationService');
const asyncHandler = require('../utils/asyncHandler');

const getLocationTree = asyncHandler(async (_req, res) => {
  res.status(200).json({ locations: await locationService.tree() });
});

const getLocationsManifest = asyncHandler(async (_req, res) => {
  res.status(200).json({ manifest: await locationService.manifest() });
});

const createLocation = asyncHandler(async (req, res) => {
  const { created, location, message } = await locationService.create(req.body);
  res.status(created ? 201 : 200).json({ location, message });
});

const deleteLocation = asyncHandler(async (req, res) => {
  await locationService.remove(req.params.id);
  res.status(200).json({ success: true, message: 'Tracking node successfully uninstalled.' });
});

module.exports = { getLocationTree, getLocationsManifest, createLocation, deleteLocation };
