# SAM's database image, as SAM's db/Dockerfile builds it, for the SAM in
# compose.yaml and the test database: PostGIS 3.5 on PostgreSQL 17 with
# TimescaleDB, which stores SAM's observations as compressed hypertables.
# No published image has both, so TimescaleDB is built from source onto the
# PostGIS image and loaded at start-up. The version follows the SAM release
# go.mod pins, and changes with the image tag in compose.yaml.
ARG BASE=postgis/postgis:17-3.5-alpine
FROM ${BASE} AS build
ARG TIMESCALEDB_VERSION=2.32.3
RUN apk add --no-cache --virtual .build git cmake make gcc musl-dev openssl-dev krb5-dev clang21 llvm21-dev icu-dev \
 && git clone --depth 1 --branch ${TIMESCALEDB_VERSION} https://github.com/timescale/timescaledb.git /src \
 && cd /src \
 && ./bootstrap -DREGRESS_CHECKS=OFF -DTAP_CHECKS=OFF -DGENERATE_DOWNGRADE_SCRIPT=OFF -DWARNINGS_AS_ERRORS=OFF -DPROJECT_INSTALL_METHOD=docker \
 && cd build && make -j"$(nproc)" install DESTDIR=/out

FROM ${BASE}
COPY --from=build /out/usr/local/ /usr/local/
# Every new cluster loads TimescaleDB and sends no telemetry.
RUN sed -r -i "s/[#]*\s*(shared_preload_libraries)\s*=\s*'(.*)'/\1 = 'timescaledb,\2'/;s/,'/'/" /usr/local/share/postgresql/postgresql.conf.sample \
 && echo "timescaledb.telemetry_level = off" >> /usr/local/share/postgresql/postgresql.conf.sample \
 && grep -q "^shared_preload_libraries = 'timescaledb'" /usr/local/share/postgresql/postgresql.conf.sample
