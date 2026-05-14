import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Base64 이미지를 받기 위해 크기 제한 완화

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// MCP 서버 연결 관리 객체
const mcpClients = {};

async function connectMcpServer(name, command, args, env = {}) {
    if (mcpClients[name]) return mcpClients[name];

    const transport = new StdioClientTransport({
        command,
        args,
        env: { ...process.env, ...env }
    });

    const client = new Client(
        { name: `report-designer-${name}`, version: '1.0.0' },
        { capabilities: {} }
    );

    await client.connect(transport);
    mcpClients[name] = client;
    console.log(`✅ MCP Server connected: ${name}`);
    return client;
}

app.post('/api/generate-wiki', async (req, res) => {
    try {
        const { imageBase64, promptData } = req.body;
        console.log("📥 위키 자동 등록 요청 수신...");

        // 1. MCP 서버 연결 (최초 1회만 연결됨)
        // MySQL 서버 (develop)
        const dbClient = await connectMcpServer('mysql', 'npx.cmd', [
            '-y',
            '@sajithrw/mcp-mysql',
            'mysql://erp:erp%404147@14.41.2.170:32002/erp_1234'
        ]);

        // Jira Wiki 서버
        const wikiClient = await connectMcpServer('wiki', 'c:\\\\Users\\\\comed\\\\Desktop\\\\업무자료\\\\테이블정의서\\\\NotebookLM_Optimized\\\\jira-wiki-mcp-main-6c264548d6718bbd7e78a0be88456d14ea6b8727\\\\build\\\\jira-wiki-mcp-windows-amd64-v1.5.exe', [], {});

        // 2. 도구(Tools) 목록 가져오기 및 Gemini 포맷 변환
        const dbTools = await dbClient.listTools();
        const wikiTools = await wikiClient.listTools();
        const allMcpTools = [...dbTools.tools, ...wikiTools.tools];

        // JSON 스키마를 Gemini 스키마로 변환 (type을 대문자로)
        const fixSchema = (schema) => {
            if (!schema) return schema;
            let fixed = { ...schema };
            if (fixed.type && typeof fixed.type === 'string') {
                fixed.type = fixed.type.toUpperCase();
            }
            if (fixed.properties) {
                const newProps = {};
                for (const [k, v] of Object.entries(fixed.properties)) {
                    newProps[k] = fixSchema(v);
                }
                fixed.properties = newProps;
            }
            if (fixed.items) {
                fixed.items = fixSchema(fixed.items);
            }
            return fixed;
        };

        const geminiTools = [{
            functionDeclarations: allMcpTools.map(t => ({
                name: t.name,
                description: t.description || 'No description',
                parameters: fixSchema(t.inputSchema)
            }))
        }];

        // 로컬 table 폴더 안의 txt/md 파일들을 읽어서 컨텍스트로 제공
        let tableSchemaContext = '';
        const tableDir = path.join(__dirname, 'table');
        if (fs.existsSync(tableDir)) {
            const files = fs.readdirSync(tableDir);
            for (const file of files) {
                if (file.endsWith('.txt') || file.endsWith('.md')) {
                    tableSchemaContext += `\n\n--- [${file}] ---\n`;
                    tableSchemaContext += fs.readFileSync(path.join(tableDir, file), 'utf-8');
                }
            }
        }

        const todayStr = new Date().toISOString().split('T')[0];
        const systemInstruction = `당신은 Amaranth 10 ERP의 화면 설계서를 작성하는 전문 AI 시스템입니다.
현재 '완전 자동화 모드'로 실행 중이며, 사용자의 프론트엔드 웹페이지에서 클릭 한 번으로 전달된 마커 이미지와 텍스트를 받았습니다.

[목표]
제공된 이미지와 데이터를 분석하고, 1차적으로 제공된 [사전 정의된 테이블 구조(table 폴더 내용)]를 확인하여 각 필드 매핑을 수행하세요.
만약 사전 정의된 테이블 구조에서 매핑 정보를 찾을 수 없거나 부족하다면, 그때 MySQL DB(mysql-mcp 도구)를 조회하여 보완하세요.
최종적으로 [설계서 정보]의 '게시글 저장위치 URL'을 부모 페이지로 삼아 '새로운 하위 위키 페이지'를 생성하세요. (기존 페이지를 덮어쓰는 행위 절대 금지!)

[수행 프로세스]
1. 데이터 분석: 텍스트에 포함된 제목, 메뉴코드, 메뉴명, 작성자, 게시글 저장위치 URL을 파악합니다.
2. 1차 매핑 (로컬 텍스트 기반): 아래 제공된 [사전 정의된 테이블 구조]를 우선적으로 검색하여 테이블 및 컬럼 매핑 정보를 찾습니다.
3. 2차 매핑 (DB 조회): 로컬 텍스트에서 찾지 못한 정보가 있다면 MySQL MCP 도구를 사용하여 DB를 직접 조회합니다.
4. 문서 구성: 아래 [Confluence Storage Format (HTML) 룰]에 따라 본문을 구성합니다.
5. 위키 등록: 사용자가 전달한 '게시글 저장위치 URL'에서 부모 페이지의 ID(pageId)를 추출합니다.
   반드시 \`wiki_create_child_page\` 도구만 호출하여 새로운 문서를 생성하세요. (wiki_update_page 절대 사용 금지)
   - parent_id: 추출한 부모 페이지 ID
   - title: [설계서 정보]의 '제목'
   - space_key: DBPKLAGO
   - content: 구성된 HTML 본문

[사전 정의된 테이블 구조 요약]
${tableSchemaContext.substring(0, 100000) /* 분당 토큰 제한(250k) 방어를 위해 10만자로 제한 */}

[Confluence Storage Format (HTML) 룰]
반드시 아래의 HTML 구조를 엄격히 지켜서 작성하세요. 일반 텍스트나 위키 마크업(h2., |, *)을 사용하면 안 되며 오직 HTML 태그(h2, table, tr, th, td, p)만 사용해야 합니다.

<h2>개요</h2>
<table class="confluenceTable">
  <tbody>
    <tr><th class="confluenceTh">메뉴코드</th><td class="confluenceTd">(마커설명에 있는 메뉴코드)</td></tr>
    <tr><th class="confluenceTh">메뉴명</th><td class="confluenceTd">(마커설명에 있는 메뉴명)</td></tr>
    <tr><th class="confluenceTh">작성일</th><td class="confluenceTd">\${todayStr}</td></tr>
  </tbody>
</table>

<h2>History</h2>
<table class="confluenceTable">
  <tbody>
    <tr><th class="confluenceTh">No</th><th class="confluenceTh">날짜</th><th class="confluenceTh">작성자</th><th class="confluenceTh">변경내용</th></tr>
    <tr><td class="confluenceTd">1</td><td class="confluenceTd">\${todayStr}</td><td class="confluenceTd">([설계서 정보]의 '작성자')</td><td class="confluenceTd">최초 작성</td></tr>
  </tbody>
</table>

<h2>출력물 이미지</h2>
<p><ac:image><ri:attachment ri:filename="출력물양식_넘버링완성.png" /></ac:image></p>

<h2>화면 표시정보</h2>
<table class="confluenceTable">
  <tbody>
    <tr>
      <th class="confluenceTh">NO</th>
      <th class="confluenceTh">컬럼명</th>
      <th class="confluenceTh">설명</th>
      <th class="confluenceTh">조회TABLE</th>
      <th class="confluenceTh">화면표시</th>
      <th class="confluenceTh">정렬</th>
      <th class="confluenceTh">비고</th>
    </tr>
    <!-- 마커 순서대로 아래 tr 태그를 반복 -->
    <tr>
      <td class="confluenceTd">(NO)</td>
      <td class="confluenceTd">(매핑된 논리 컬럼명)</td>
      <td class="confluenceTd">(마커설명)</td>
      <td class="confluenceTd">(매핑된 DB 테이블명.물리컬럼명)</td>
      <td class="confluenceTd">(기본값 L, 우측정렬 시 R 등)</td>
      <td class="confluenceTd"></td>
      <td class="confluenceTd"></td>
    </tr>
  </tbody>
</table>

* 표 작성 규칙:
- NO: 마커 번호 그대로 기재 (빠진 번호 없이 전체 누락 방지!)
- 컬럼명: 이미지에서 파악한 필드 한글명
- 설명: 테이블의 무슨 값인지 상세 설명
- 조회TABLE / 화면표시 구분:
  [단순출력] 조회TABLE = LDELIVER.ISU_NB / 화면표시 = LDELIVER.ISU_NB
  [JOIN필요] 조회TABLE = LDELIVER.TR_CD / 화면표시 = STRADE.TR_NM
  [집계] 조회TABLE = SUM(테이블.컬럼) / 화면표시 = SUM(테이블.컬럼)
  [고정문구] 조회TABLE = - / 화면표시 = 고정문구
- 정렬 규칙: L (문자열, 고정문구), C (날짜, 번호, 코드), R (수량, 단가, 금액)
- 비고 규칙: 불확실하면 '(확인필요)', 날짜 포맷 명시, '한글금액변환', '전기이월' 등 기재

[매우 중요한 경고]
절대로 위키 등록을 한 척(가짜로 텍스트만 반환)하지 마세요! 
당신은 반드시 마지막 단계에서 \`wiki_create_child_page\` 도구를 **실제로 호출**해야 합니다. 
도구를 호출하지 않고 텍스트로만 "성공했습니다"라고 응답하면 절대 안 됩니다.`;

        console.log("🤖 AI 분석 및 도구 호출 시작...");

        let history = [
            {
                role: "user",
                parts: [
                    { text: promptData },
                    {
                        inlineData: {
                            mimeType: "image/png",
                            data: imageBase64.replace(/^data:image\/\w+;base64,/, "")
                        }
                    }
                ]
            }
        ];

        let response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: history,
            config: { systemInstruction, tools: geminiTools, temperature: 0.2 }
        });

        let functionCalls = response.candidates?.[0]?.content?.parts?.filter(p => p.functionCall)?.map(p => p.functionCall) || [];

        while (functionCalls && functionCalls.length > 0) {
            // 어시스턴트의 호출 내용을 히스토리에 추가
            history.push(response.candidates[0].content);

            const functionResponses = [];

            for (const call of functionCalls) {
                console.log(`🛠️ AI가 도구를 호출합니다: ${call.name}`);

                let result = {};
                try {
                    const client = dbTools.tools.find(t => t.name === call.name) ? dbClient : wikiClient;
                    const mcpResult = await client.callTool({ name: call.name, arguments: call.args });
                    const textContent = mcpResult.content.find(c => c.type === 'text')?.text || 'Success';
                    result = { response: textContent };
                    console.log(`✅ 도구 응답 성공 (${call.name})`);

                    if (call.name === 'wiki_create_child_page' || call.name === 'wiki_update_page') {
                        console.log("=========================================");
                        console.log(`🔗 위키 등록 결과: \n${textContent}`);
                        console.log("=========================================");

                        // 📎 Confluence에 이미지 수동 첨부 (REST API)
                        try {
                            const match = textContent.match(/\(ID:\s*(\d+)\)/i) || textContent.match(/pageId=(\d+)/) || textContent.match(/id["']?\s*:\s*["']?(\d+)/i) || textContent.match(/\/(\d+)\/?$/);
                            if (match) {
                                const pageId = match[1];
                                console.log(`📎 페이지(${pageId})에 이미지 첨부를 시도합니다...`);

                                const buffer = Buffer.from(imageBase64.replace(/^data:image\/\w+;base64,/, ""), 'base64');
                                const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
                                let body = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="출력물양식_넘버링완성.png"\r\nContent-Type: image/png\r\n\r\n`;

                                const payload = Buffer.concat([
                                    Buffer.from(body, 'utf8'),
                                    buffer,
                                    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8')
                                ]);

                                const auth = Buffer.from(`${process.env.CONFLUENCE_USERNAME}:${process.env.CONFLUENCE_PASSWORD}`).toString('base64');
                                const attachResponse = await fetch(`http://wiki.duzon.com:8080/rest/api/content/${pageId}/child/attachment`, {
                                    method: 'POST',
                                    headers: {
                                        'Authorization': `Basic ${auth}`,
                                        'X-Atlassian-Token': 'nocheck',
                                        'Content-Type': `multipart/form-data; boundary=${boundary}`
                                    },
                                    body: payload
                                });

                                if (attachResponse.ok) {
                                    console.log("📎 이미지 첨부 성공!");
                                } else {
                                    console.error("📎 이미지 첨부 실패:", await attachResponse.text());
                                }
                            } else {
                                console.log("📎 위키 응답에서 PageID를 찾지 못해 이미지를 첨부하지 못했습니다. 응답값:", textContent);
                            }
                        } catch (attachErr) {
                            console.error("📎 이미지 첨부 중 오류 발생:", attachErr);
                        }
                    }
                } catch (error) {
                    console.error(`❌ 도구 실행 오류 (${call.name}):`, error);
                    result = { error: error.message };
                }

                functionResponses.push({
                    functionResponse: {
                        name: call.name,
                        response: result
                    }
                });
            }

            // 결과를 히스토리에 추가 후 다시 호출
            history.push({ role: "user", parts: functionResponses });

            response = await ai.models.generateContent({
                model: "gemini-2.5-flash",
                contents: history,
                config: { systemInstruction, tools: geminiTools, temperature: 0.2 }
            });

            // 다음 루프를 위한 갱신
            functionCalls = response.candidates?.[0]?.content?.parts?.filter(p => p.functionCall)?.map(p => p.functionCall) || [];
        }

        const finalText = response.candidates?.[0]?.content?.parts?.find(p => p.text)?.text || '위키 등록을 성공적으로 완료했습니다.';
        console.log("🎉 AI 위키 등록 완료!");
        console.log("=========================================");
        console.log(finalText);
        console.log("=========================================");
        res.json({ success: true, message: "위키 등록 및 매핑이 완료되었습니다.", aiResponse: finalText });

    } catch (error) {
        console.error("❌ 처리 중 오류 발생:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`🚀 Report Designer AI Backend running on http://localhost:${PORT}`);
});
