import { Injectable } from '@nestjs/common';
import { City, Country, State } from 'country-state-city';

export type LocationCountry = {
    isoCode: string;
    name: string;
    phonecode: string;
    currency: string;
};

export type LocationState = {
    isoCode: string;
    name: string;
    countryCode: string;
};

export type LocationCity = {
    name: string;
    countryCode: string;
    stateCode: string;
    latitude: string;
    longitude: string;
};

export type ResolvedCatalogCity = {
    name: string;
    stateName: string;
    stateCode: string;
    countryName: string;
    countryCode: string;
    latitude: string;
    longitude: string;
};

/*
 * Read-only country, state, and city data from country-state-city.
 * Nothing here is written to Postgres. Vehicle create still needs a cities row,
 * which LocationsService inserts after this lookup succeeds.
 */
@Injectable()
export class LocationCatalog {
    countries(): LocationCountry[] {
        return Country.getAllCountries()
            .map((country) => ({
                isoCode: country.isoCode,
                name: country.name,
                phonecode: country.phonecode,
                currency: country.currency,
            }))
            .sort((left, right) => left.name.localeCompare(right.name));
    }

    states(countryCode: string): LocationState[] | undefined {
        if (!Country.getCountryByCode(countryCode)) return undefined;
        return State.getStatesOfCountry(countryCode)
            .map((state) => ({
                isoCode: state.isoCode,
                name: state.name,
                countryCode: state.countryCode,
            }))
            .sort((left, right) => left.name.localeCompare(right.name));
    }

    cities(countryCode: string, stateCode: string): LocationCity[] | undefined {
        const state = State.getStateByCodeAndCountry(stateCode, countryCode);
        if (!state) return undefined;
        return City.getCitiesOfState(countryCode, stateCode)
            .map((city) => ({
                name: city.name,
                countryCode: city.countryCode,
                stateCode: city.stateCode,
                latitude: city.latitude ?? '',
                longitude: city.longitude ?? '',
            }))
            .sort((left, right) => left.name.localeCompare(right.name));
    }

    /*
     * Canonical package names and coordinates for one city.
     * Matching is case-insensitive. Undefined means the triple is not in the catalog.
     */
    findCity(
        countryCode: string,
        stateCode: string,
        cityName: string,
    ): ResolvedCatalogCity | undefined {
        const country = Country.getCountryByCode(countryCode);
        const state = State.getStateByCodeAndCountry(stateCode, countryCode);
        if (!country || !state) return undefined;
        const wanted = cityName.trim().toLowerCase();
        const city = City.getCitiesOfState(countryCode, stateCode).find(
            (row) => row.name.trim().toLowerCase() === wanted,
        );
        if (!city) return undefined;
        return {
            name: city.name,
            stateName: state.name,
            stateCode: state.isoCode,
            countryName: country.name,
            countryCode: country.isoCode,
            latitude: city.latitude ?? '',
            longitude: city.longitude ?? '',
        };
    }
}
