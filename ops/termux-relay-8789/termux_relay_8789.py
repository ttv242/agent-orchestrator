import asyncio
import os

LISTEN_HOST = os.getenv("RELAY_LISTEN_HOST", "0.0.0.0")
LISTEN_PORT = int(os.getenv("RELAY_LISTEN_PORT", "8789"))
TARGET_HOST = os.getenv("RELAY_TARGET_HOST", "127.0.0.1")
TARGET_PORT = int(os.getenv("RELAY_TARGET_PORT", "8788"))
MAX_CONCURRENT = int(os.getenv("RELAY_MAX_CONCURRENT", "6"))
CONNECT_TIMEOUT = float(os.getenv("RELAY_CONNECT_TIMEOUT", "5.0"))
IDLE_TIMEOUT = float(os.getenv("RELAY_IDLE_TIMEOUT", "25.0"))
CHUNK_SIZE = 65536

sem = asyncio.Semaphore(MAX_CONCURRENT)


async def pipe(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        while True:
            data = await asyncio.wait_for(reader.read(CHUNK_SIZE), timeout=IDLE_TIMEOUT)
            if not data:
                break
            writer.write(data)
            await writer.drain()
    except (asyncio.TimeoutError, ConnectionResetError, BrokenPipeError, OSError):
        pass
    finally:
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:
            pass


async def handle_client(client_reader: asyncio.StreamReader, client_writer: asyncio.StreamWriter) -> None:
    acquired = False
    try:
        await asyncio.wait_for(sem.acquire(), timeout=15.0)
        acquired = True
        try:
            upstream_reader, upstream_writer = await asyncio.wait_for(
                asyncio.open_connection(TARGET_HOST, TARGET_PORT),
                timeout=CONNECT_TIMEOUT,
            )
        except Exception as exc:
            print(f"[relay] connect {TARGET_HOST}:{TARGET_PORT} failed: {exc}", flush=True)
            try:
                client_writer.close()
                await client_writer.wait_closed()
            except Exception:
                pass
            return

        t1 = asyncio.create_task(pipe(client_reader, upstream_writer))
        t2 = asyncio.create_task(pipe(upstream_reader, client_writer))
        try:
            await asyncio.wait([t1, t2], return_when=asyncio.FIRST_COMPLETED)
        finally:
            for t in (t1, t2):
                if not t.done():
                    t.cancel()
            await asyncio.gather(t1, t2, return_exceptions=True)
            for w in (upstream_writer, client_writer):
                try:
                    w.close()
                    await w.wait_closed()
                except Exception:
                    pass
    except asyncio.TimeoutError:
        print(f"[relay] semaphore wait timeout (>15s), limit={MAX_CONCURRENT}", flush=True)
        try:
            client_writer.close()
            await client_writer.wait_closed()
        except Exception:
            pass
    except Exception as exc:
        print(f"[relay] client error: {exc}", flush=True)
        try:
            client_writer.close()
        except Exception:
            pass
    finally:
        if acquired:
            sem.release()


async def main() -> None:
    server = await asyncio.start_server(handle_client, LISTEN_HOST, LISTEN_PORT, reuse_address=True)
    addrs = ", ".join(str(s.getsockname()) for s in (server.sockets or []))
    print(f"[relay] listening on {addrs} -> {TARGET_HOST}:{TARGET_PORT} (max_concurrent={MAX_CONCURRENT})", flush=True)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
