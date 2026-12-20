const orderRepo = require('../repositories/orderRepository');
const { requireText, optionalText } = require('../utils/validate');

function create(body) {
  return orderRepo.insert({
    projectName: requireText(body.project_name, 'project_name'),
    orderedFor: requireText(body.ordered_for, 'ordered_for'),
    originSource: requireText(body.origin_source, 'origin_source'),
    documentImageUrl: optionalText(body.document_image_url, 'document_image_url', 2048),
  });
}

const list = () => orderRepo.findAll();

module.exports = { create, list };
