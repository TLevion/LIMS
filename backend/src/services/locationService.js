const locationRepo = require('../repositories/locationRepository');
const itemRepo = require('../repositories/itemRepository');
const { withTransaction } = require('../db/transaction');
const AppError = require('../utils/AppError');
const { LOCATION_TYPES } = require('../constants');
const { requireText, oneOf, toId } = require('../utils/validate');
const { formatLocatorSlug } = require('../utils/locator');

const tree = () => locationRepo.findAll();
const manifest = () => locationRepo.findManifest();

async function create(body) {
  const name = requireText(body.name, 'name');
  const type = oneOf(body.type, LOCATION_TYPES, 'type');
  const parentId = body.parent_id ? toId(body.parent_id, 'parent_id') : null;

  return withTransaction(async (db) => {
    const slug = formatLocatorSlug(name, type);
    let locatorId;

    if (type === 'Cabinet') {
      locatorId = slug;
    } else if (parentId) {
      const parent = await locationRepo.findLocatorById(parentId, db);
      if (!parent) throw AppError.notFound('Parent structural node reference not found.');
      locatorId = `${parent.unique_locator_id},${slug}`;
    } else {
      throw AppError.badRequest(`A structural element of type ${type} requires a parent node target.`);
    }

    const record = await locationRepo.upsert({ name, type, parentId, locatorId }, db);
    return {
      created: record.is_inserted,
      location: record,
      message: record.is_inserted ? 'Node created.' : 'Existing mapping node updated successfully.',
    };
  });
}

async function remove(rawId) {
  const id = toId(rawId, 'id');
  return withTransaction(async (db) => {
    if (await locationRepo.hasChildren(id, db)) {
      throw AppError.badRequest('Cannot delete this node. Please empty and delete its internal sub-locations (Shelves/Bins) first!');
    }
    if (await itemRepo.existsAtLocation(id, db)) {
      throw AppError.badRequest('This location contains registered stock items. Move or delete the inventory items before removing this node.');
    }
    const deleted = await locationRepo.deleteById(id, db);
    if (!deleted) throw AppError.notFound('Storage location tracking record not found.');
  });
}

module.exports = { tree, manifest, create, remove };
