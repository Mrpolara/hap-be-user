import { eq } from 'drizzle-orm';

import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import { platformSettings } from '@/database/schema';
import type { VehicleDocument } from '@/database/types';

/*
 * Legal vehicle documents are config, not a service array.
 * privateTypes applies when commercial_use is false.
 * commercialTypes applies when commercial_use is true.
 * The database default commercial list includes commercial_permit.
 */
export type VehicleDocumentType = VehicleDocument['documentType'];

export type RequiredVehicleDocumentConfig = {
    privateTypes: VehicleDocumentType[];
    commercialTypes: VehicleDocumentType[];
};

const LIVE_DOCUMENT_STATUSES = new Set(['pending', 'under_review', 'verified']);

/*
 * Reads the singleton legal lists. A missing settings row is a persistence
 * invariant failure, not an empty legal list.
 */
export async function loadRequiredVehicleDocumentTypes(
    db: DrizzleDbOrTx,
): Promise<RequiredVehicleDocumentConfig> {
    const [row] = await db
        .select({
            privateTypes: platformSettings.requiredVehicleDocumentTypes,
            commercialTypes:
                platformSettings.requiredCommercialVehicleDocumentTypes,
        })
        .from(platformSettings)
        .where(eq(platformSettings.id, 1));
    if (!row) throw new PersistenceInvariantException();
    return row;
}

/*
 * Selects the configured list for this vehicle. Does not append a type of its own.
 */
export function requiredTypesFor(
    commercialUse: boolean,
    config: RequiredVehicleDocumentConfig,
): VehicleDocumentType[] {
    return commercialUse ? config.commercialTypes : config.privateTypes;
}

export function hasPrimaryImage(images: { isPrimary: boolean }[]): boolean {
    return images.some((image) => image.isPrimary);
}

/*
 * A required type is satisfied by one live, unexpired row.
 * Rejected and superseded rows do not count. Null expiry does not expire.
 */
export function hasRequiredDocuments(
    required: readonly string[],
    documents: Pick<VehicleDocument, 'documentType' | 'status' | 'expiresAt'>[],
    now = new Date(),
): boolean {
    return required.every((type) =>
        documents.some(
            (document) =>
                document.documentType === type &&
                LIVE_DOCUMENT_STATUSES.has(document.status) &&
                (document.expiresAt === null || document.expiresAt > now),
        ),
    );
}
