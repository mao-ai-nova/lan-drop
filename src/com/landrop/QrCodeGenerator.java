package com.landrop;

import java.nio.charset.StandardCharsets;

/**
 * Pure local ISO/IEC 18004 QR Code generator (Byte mode, Error Correction Level M, Versions 1-6).
 * Renders crisp SVG output with 4-module quiet zone and zero external dependencies.
 */
public final class QrCodeGenerator {

    private static final int[] GF_EXP = new int[512];
    private static final int[] GF_LOG = new int[256];

    static {
        int x = 1;
        for (int i = 0; i < 255; i++) {
            GF_EXP[i] = x;
            GF_EXP[i + 255] = x;
            GF_LOG[x] = i;
            x <<= 1;
            if ((x & 0x100) != 0) {
                x ^= 0x11D;
            }
        }
    }

    private static final class VersionSpec {
        final int version;
        final int size;
        final int totalCodewords;
        final int dataCodewords;
        final int blocks;
        final int dataPerBlock;
        final int ecPerBlock;
        final int maxBytes;
        final int[] alignCoords;

        VersionSpec(int version, int totalCodewords, int dataCodewords, int blocks,
                    int dataPerBlock, int ecPerBlock, int maxBytes, int[] alignCoords) {
            this.version = version;
            this.size = 17 + 4 * version;
            this.totalCodewords = totalCodewords;
            this.dataCodewords = dataCodewords;
            this.blocks = blocks;
            this.dataPerBlock = dataPerBlock;
            this.ecPerBlock = ecPerBlock;
            this.maxBytes = maxBytes;
            this.alignCoords = alignCoords;
        }
    }

    // EC Level M parameters for Versions 1-6 (all have uniform block sizes)
    private static final VersionSpec[] VERSIONS = {
        new VersionSpec(1, 26, 16, 1, 16, 10, 14, new int[] {}),
        new VersionSpec(2, 44, 28, 1, 28, 16, 26, new int[] {6, 18}),
        new VersionSpec(3, 70, 44, 1, 44, 26, 42, new int[] {6, 22}),
        new VersionSpec(4, 100, 64, 2, 32, 18, 62, new int[] {6, 26}),
        new VersionSpec(5, 134, 86, 2, 43, 24, 84, new int[] {6, 30}),
        new VersionSpec(6, 172, 108, 4, 27, 16, 106, new int[] {6, 34})
    };

    private QrCodeGenerator() {
    }

    /**
     * Encodes the given text into a QR code boolean matrix (true = dark module).
     */
    public static boolean[][] encode(String text) {
        if (text == null) {
            text = "";
        }
        byte[] payload = text.getBytes(StandardCharsets.UTF_8);
        VersionSpec spec = selectVersion(payload.length);
        byte[] dataCodewords = encodeDataCodewords(payload, spec);
        byte[] finalCodewords = interleaveWithEc(dataCodewords, spec);

        int size = spec.size;
        boolean[][] baseModules = new boolean[size][size];
        boolean[][] isFunction = new boolean[size][size];

        drawFunctionPatterns(baseModules, isFunction, spec);
        placeDataBits(baseModules, isFunction, finalCodewords);

        int bestMask = 0;
        int bestPenalty = Integer.MAX_VALUE;
        boolean[][] bestMatrix = null;

        for (int mask = 0; mask < 8; mask++) {
            boolean[][] candidate = applyMaskCopy(baseModules, isFunction, mask);
            drawFormatBits(candidate, mask);
            int penalty = evaluatePenalty(candidate);
            if (penalty < bestPenalty) {
                bestPenalty = penalty;
                bestMask = mask;
                bestMatrix = candidate;
            }
        }
        // Keep bestMask used clearly
        if (bestMatrix == null) {
            bestMatrix = applyMaskCopy(baseModules, isFunction, bestMask);
            drawFormatBits(bestMatrix, bestMask);
        }
        return bestMatrix;
    }

    /**
     * Encodes the given text into a crisp standalone SVG QR code with a 4-module quiet zone.
     */
    public static String toSvg(String text) {
        boolean[][] matrix = encode(text);
        int size = matrix.length;
        int quiet = 4;
        int fullSize = size + quiet * 2;

        StringBuilder path = new StringBuilder();
        for (int r = 0; r < size; r++) {
            int c = 0;
            while (c < size) {
                if (matrix[r][c]) {
                    int start = c;
                    while (c < size && matrix[r][c]) {
                        c++;
                    }
                    int run = c - start;
                    path.append('M').append(start + quiet).append(' ').append(r + quiet)
                        .append('h').append(run).append("v1h-").append(run).append('z');
                } else {
                    c++;
                }
            }
        }

        StringBuilder svg = new StringBuilder(path.length() + 256);
        svg.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        svg.append("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 ")
           .append(fullSize).append(' ').append(fullSize)
           .append("\" shape-rendering=\"crispEdges\" role=\"img\" aria-label=\"QR Code\">\n");
        svg.append("  <rect width=\"").append(fullSize).append("\" height=\"").append(fullSize).append("\" fill=\"#ffffff\"/>\n");
        svg.append("  <path fill=\"#0f172a\" d=\"").append(path).append("\"/>\n");
        svg.append("</svg>\n");
        return svg.toString();
    }

    private static VersionSpec selectVersion(int byteLen) {
        for (VersionSpec spec : VERSIONS) {
            if (byteLen <= spec.maxBytes) {
                return spec;
            }
        }
        throw new IllegalArgumentException("QR payload exceeds Version 6 EC-M capacity (106 bytes): " + byteLen);
    }

    private static byte[] encodeDataCodewords(byte[] payload, VersionSpec spec) {
        int totalBits = spec.dataCodewords * 8;
        BitBuffer bb = new BitBuffer(totalBits);

        // Byte mode indicator: 0100
        bb.appendBits(0b0100, 4);
        // Character count (8 bits for Versions 1-9 in Byte mode)
        bb.appendBits(payload.length, 8);
        for (byte b : payload) {
            bb.appendBits(b & 0xFF, 8);
        }

        // Terminator: up to 4 zero bits
        int terminatorLen = Math.min(4, totalBits - bb.bitLength);
        bb.appendBits(0, terminatorLen);

        // Pad to byte boundary
        int rem = bb.bitLength % 8;
        if (rem != 0) {
            bb.appendBits(0, 8 - rem);
        }

        // Pad bytes 0xEC and 0x11 alternating until full data capacity
        int padToggle = 0;
        while (bb.bitLength < totalBits) {
            bb.appendBits((padToggle & 1) == 0 ? 0xEC : 0x11, 8);
            padToggle++;
        }
        return bb.toByteArray();
    }

    private static byte[] interleaveWithEc(byte[] data, VersionSpec spec) {
        int blocks = spec.blocks;
        int dataPerBlock = spec.dataPerBlock;
        int ecPerBlock = spec.ecPerBlock;

        byte[][] dataBlocks = new byte[blocks][dataPerBlock];
        byte[][] ecBlocks = new byte[blocks][ecPerBlock];
        int[] genPoly = buildGeneratorPoly(ecPerBlock);

        int offset = 0;
        for (int b = 0; b < blocks; b++) {
            System.arraycopy(data, offset, dataBlocks[b], 0, dataPerBlock);
            offset += dataPerBlock;
            ecBlocks[b] = computeReedSolomon(dataBlocks[b], genPoly, ecPerBlock);
        }

        byte[] out = new byte[spec.totalCodewords];
        int idx = 0;
        for (int i = 0; i < dataPerBlock; i++) {
            for (int b = 0; b < blocks; b++) {
                out[idx++] = dataBlocks[b][i];
            }
        }
        for (int i = 0; i < ecPerBlock; i++) {
            for (int b = 0; b < blocks; b++) {
                out[idx++] = ecBlocks[b][i];
            }
        }
        return out;
    }

    static int[] buildGeneratorPoly(int ecCount) {
        int[] poly = new int[] {1};
        for (int i = 0; i < ecCount; i++) {
            int root = GF_EXP[i];
            int[] next = new int[poly.length + 1];
            next[0] = poly[0];
            for (int j = 1; j < poly.length; j++) {
                next[j] = poly[j] ^ gfMul(poly[j - 1], root);
            }
            next[poly.length] = gfMul(poly[poly.length - 1], root);
            poly = next;
        }
        return poly;
    }

    static byte[] computeReedSolomon(byte[] data, int[] genPoly, int ecCount) {
        int[] rem = new int[data.length + ecCount];
        for (int i = 0; i < data.length; i++) {
            rem[i] = data[i] & 0xFF;
        }
        for (int i = 0; i < data.length; i++) {
            int factor = rem[i];
            if (factor != 0) {
                for (int j = 0; j < genPoly.length; j++) {
                    rem[i + j] ^= gfMul(genPoly[j], factor);
                }
            }
        }
        byte[] ec = new byte[ecCount];
        for (int i = 0; i < ecCount; i++) {
            ec[i] = (byte) rem[data.length + i];
        }
        return ec;
    }

    static int gfMul(int a, int b) {
        if (a == 0 || b == 0) {
            return 0;
        }
        return GF_EXP[GF_LOG[a] + GF_LOG[b]];
    }

    private static void drawFunctionPatterns(boolean[][] modules, boolean[][] isFunc, VersionSpec spec) {
        int size = spec.size;

        // 3 Finder patterns + 1-module white separators
        drawFinder(modules, isFunc, 0, 0);
        drawFinder(modules, isFunc, 0, size - 7);
        drawFinder(modules, isFunc, size - 7, 0);

        // Alignment patterns (Versions 2-6)
        int[] coords = spec.alignCoords;
        for (int r : coords) {
            for (int c : coords) {
                // Skip locations overlapping the 3 finder patterns
                if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 8) || (r >= size - 8 && c <= 8)) {
                    continue;
                }
                drawAlignment(modules, isFunc, r, c);
            }
        }

        // Timing patterns (row 6 and col 6)
        for (int i = 8; i < size - 8; i++) {
            boolean dark = (i % 2 == 0);
            if (!isFunc[6][i]) {
                modules[6][i] = dark;
                isFunc[6][i] = true;
            }
            if (!isFunc[i][6]) {
                modules[i][6] = dark;
                isFunc[i][6] = true;
            }
        }

        // Fixed dark module
        modules[size - 8][8] = true;
        isFunc[size - 8][8] = true;

        // Reserve format info areas so data placement skips them
        for (int i = 0; i <= 8; i++) {
            if (i != 6) {
                isFunc[8][i] = true;
                isFunc[i][8] = true;
            }
        }
        for (int i = size - 8; i < size; i++) {
            isFunc[8][i] = true;
        }
        for (int i = size - 7; i < size; i++) {
            isFunc[i][8] = true;
        }
    }

    private static void drawFinder(boolean[][] modules, boolean[][] isFunc, int top, int left) {
        int size = modules.length;
        for (int dr = -1; dr <= 7; dr++) {
            for (int dc = -1; dc <= 7; dc++) {
                int r = top + dr;
                int c = left + dc;
                if (r < 0 || r >= size || c < 0 || c >= size) {
                    continue;
                }
                int dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
                boolean dark = (dist != 2 && dist != 4);
                modules[r][c] = dark;
                isFunc[r][c] = true;
            }
        }
    }

    private static void drawAlignment(boolean[][] modules, boolean[][] isFunc, int centerR, int centerC) {
        for (int dr = -2; dr <= 2; dr++) {
            for (int dc = -2; dc <= 2; dc++) {
                int dist = Math.max(Math.abs(dr), Math.abs(dc));
                modules[centerR + dr][centerC + dc] = (dist != 1);
                isFunc[centerR + dr][centerC + dc] = true;
            }
        }
    }

    private static void placeDataBits(boolean[][] modules, boolean[][] isFunc, byte[] codewords) {
        int size = modules.length;
        int totalBits = codewords.length * 8;
        int bitIndex = 0;
        boolean upward = true;

        for (int right = size - 1; right >= 1; right -= 2) {
            if (right == 6) {
                right = 5;
            }
            for (int step = 0; step < size; step++) {
                int r = upward ? (size - 1 - step) : step;
                for (int offset = 0; offset < 2; offset++) {
                    int c = right - offset;
                    if (!isFunc[r][c]) {
                        boolean dark = false;
                        if (bitIndex < totalBits) {
                            int byteIdx = bitIndex >>> 3;
                            int bitInByte = 7 - (bitIndex & 7);
                            dark = ((codewords[byteIdx] >>> bitInByte) & 1) != 0;
                            bitIndex++;
                        }
                        modules[r][c] = dark;
                    }
                }
            }
            upward = !upward;
        }
    }

    private static boolean[][] applyMaskCopy(boolean[][] base, boolean[][] isFunc, int mask) {
        int size = base.length;
        boolean[][] out = new boolean[size][size];
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                boolean val = base[r][c];
                if (!isFunc[r][c] && shouldInvert(mask, r, c)) {
                    val = !val;
                }
                out[r][c] = val;
            }
        }
        return out;
    }

    private static boolean shouldInvert(int mask, int r, int c) {
        switch (mask) {
            case 0:
                return (r + c) % 2 == 0;
            case 1:
                return r % 2 == 0;
            case 2:
                return c % 3 == 0;
            case 3:
                return (r + c) % 3 == 0;
            case 4:
                return (r / 2 + c / 3) % 2 == 0;
            case 5:
                return ((r * c) % 2) + ((r * c) % 3) == 0;
            case 6:
                return (((r * c) % 2) + ((r * c) % 3)) % 2 == 0;
            case 7:
                return (((r + c) % 2) + ((r * c) % 3)) % 2 == 0;
            default:
                return false;
        }
    }

    /**
     * Computes 15-bit BCH(15,5) format info for EC Level M (00) + mask (0..7) and writes both copies.
     */
    static int computeFormatBitsEcM(int mask) {
        int data = (0b00 << 3) | (mask & 0b111);
        int rem = data << 10;
        for (int i = 4; i >= 0; i--) {
            if (((rem >>> (i + 10)) & 1) != 0) {
                rem ^= (0x537 << i);
            }
        }
        int raw = (data << 10) | rem;
        return raw ^ 0x5412;
    }

    private static void drawFormatBits(boolean[][] matrix, int mask) {
        int size = matrix.length;
        int fmt = computeFormatBitsEcM(mask);

        // Top-left copy (bits 14 down to 0)
        for (int i = 0; i <= 5; i++) {
            matrix[8][i] = ((fmt >>> (14 - i)) & 1) != 0;
        }
        matrix[8][7] = ((fmt >>> 8) & 1) != 0;
        matrix[8][8] = ((fmt >>> 7) & 1) != 0;
        matrix[7][8] = ((fmt >>> 6) & 1) != 0;
        for (int i = 0; i <= 5; i++) {
            matrix[5 - i][8] = ((fmt >>> (5 - i)) & 1) != 0;
        }

        // Bottom-left and top-right copies
        for (int i = 0; i < 7; i++) {
            matrix[size - 1 - i][8] = ((fmt >>> (14 - i)) & 1) != 0;
        }
        for (int i = 0; i < 8; i++) {
            matrix[8][size - 8 + i] = ((fmt >>> (7 - i)) & 1) != 0;
        }
    }

    private static int evaluatePenalty(boolean[][] m) {
        int size = m.length;
        int penalty = 0;

        // Rule 1: 5+ consecutive same-color modules in rows and columns
        for (int r = 0; r < size; r++) {
            int runLen = 1;
            for (int c = 1; c < size; c++) {
                if (m[r][c] == m[r][c - 1]) {
                    runLen++;
                } else {
                    if (runLen >= 5) {
                        penalty += 3 + (runLen - 5);
                    }
                    runLen = 1;
                }
            }
            if (runLen >= 5) {
                penalty += 3 + (runLen - 5);
            }
        }
        for (int c = 0; c < size; c++) {
            int runLen = 1;
            for (int r = 1; r < size; r++) {
                if (m[r][c] == m[r - 1][c]) {
                    runLen++;
                } else {
                    if (runLen >= 5) {
                        penalty += 3 + (runLen - 5);
                    }
                    runLen = 1;
                }
            }
            if (runLen >= 5) {
                penalty += 3 + (runLen - 5);
            }
        }

        // Rule 2: 2x2 blocks of same color
        for (int r = 0; r < size - 1; r++) {
            for (int c = 0; c < size - 1; c++) {
                boolean v = m[r][c];
                if (m[r][c + 1] == v && m[r + 1][c] == v && m[r + 1][c + 1] == v) {
                    penalty += 3;
                }
            }
        }

        // Rule 3: 1:1:3:1:1 finder-like pattern with 4 light modules on either side
        for (int r = 0; r < size; r++) {
            for (int c = 0; c <= size - 11; c++) {
                if (matchesFinderLikeRow(m, r, c)) {
                    penalty += 40;
                }
            }
        }
        for (int c = 0; c < size; c++) {
            for (int r = 0; r <= size - 11; r++) {
                if (matchesFinderLikeCol(m, r, c)) {
                    penalty += 40;
                }
            }
        }

        // Rule 4: dark module ratio deviation from 50%
        int darkCount = 0;
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                if (m[r][c]) {
                    darkCount++;
                }
            }
        }
        int total = size * size;
        int k = (int) Math.floor(Math.abs((darkCount * 100.0 / total) - 50.0) / 5.0);
        penalty += k * 10;

        return penalty;
    }

    private static boolean matchesFinderLikeRow(boolean[][] m, int r, int c) {
        // 10111010000 or 00001011101
        boolean p1 = m[r][c] && !m[r][c + 1] && m[r][c + 2] && m[r][c + 3] && m[r][c + 4]
            && !m[r][c + 5] && m[r][c + 6] && !m[r][c + 7] && !m[r][c + 8] && !m[r][c + 9] && !m[r][c + 10];
        boolean p2 = !m[r][c] && !m[r][c + 1] && !m[r][c + 2] && !m[r][c + 3] && m[r][c + 4]
            && !m[r][c + 5] && m[r][c + 6] && m[r][c + 7] && m[r][c + 8] && !m[r][c + 9] && m[r][c + 10];
        return p1 || p2;
    }

    private static boolean matchesFinderLikeCol(boolean[][] m, int r, int c) {
        boolean p1 = m[r][c] && !m[r + 1][c] && m[r + 2][c] && m[r + 3][c] && m[r + 4][c]
            && !m[r + 5][c] && m[r + 6][c] && !m[r + 7][c] && !m[r + 8][c] && !m[r + 9][c] && !m[r + 10][c];
        boolean p2 = !m[r][c] && !m[r + 1][c] && !m[r + 2][c] && !m[r + 3][c] && m[r + 4][c]
            && !m[r + 5][c] && m[r + 6][c] && m[r + 7][c] && m[r + 8][c] && !m[r + 9][c] && m[r + 10][c];
        return p1 || p2;
    }

    private static final class BitBuffer {
        final byte[] bytes;
        int bitLength = 0;

        BitBuffer(int capacityBits) {
            this.bytes = new byte[(capacityBits + 7) / 8];
        }

        void appendBits(int value, int count) {
            for (int i = count - 1; i >= 0; i--) {
                int bit = (value >>> i) & 1;
                if (bit != 0) {
                    int byteIdx = bitLength >>> 3;
                    int shift = 7 - (bitLength & 7);
                    bytes[byteIdx] |= (byte) (1 << shift);
                }
                bitLength++;
            }
        }

        byte[] toByteArray() {
            return bytes;
        }
    }
}
