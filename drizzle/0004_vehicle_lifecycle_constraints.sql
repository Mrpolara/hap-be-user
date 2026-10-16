CREATE UNIQUE INDEX vehicle_documents_vehicle_id_document_type_live_idx
ON vehicle_documents (vehicle_id, document_type)
WHERE status IN ('pending', 'under_review', 'verified');
