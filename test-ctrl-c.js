const puppeteer = require("puppeteer");
const chalk = require("chalk");

async function testCtrlC() {
  console.log(chalk.blue("🧪 Testing Ctrl+C Detection..."));

  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
    args: ["--start-maximized"],
  });

  const page = await browser.newPage();

  // Setup Ctrl+C listener
  await page.evaluateOnNewDocument(() => {
    let detected = false;
    document.addEventListener("keydown", (event) => {
      if (event.ctrlKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        if (!detected) {
          detected = true;
          window.ctrlCDetected = true;

          // Show success message
          const notification = document.createElement("div");
          notification.style.cssText = `
                        position: fixed;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                        background: #00ff00;
                        color: black;
                        padding: 20px;
                        border-radius: 10px;
                        font-size: 20px;
                        font-weight: bold;
                        z-index: 10000;
                        box-shadow: 0 5px 15px rgba(0,0,0,0.3);
                    `;
          notification.textContent = "✅ Ctrl+C DETECTED! Test Successful!";
          document.body.appendChild(notification);
        }
      }
    });
  });

  // Navigate to a simple page
  await page.goto(
    "data:text/html,<html><body><h1>Press Ctrl+C to test detection</h1><p>If detection works, you'll see a green notification</p></body></html>"
  );

  console.log(chalk.yellow("👆 Press Ctrl+C in the browser window to test..."));
  console.log(chalk.white("⏳ Waiting for Ctrl+C detection..."));

  // Wait for Ctrl+C detection
  let detected = false;
  while (!detected) {
    try {
      detected = await page.evaluate(() => window.ctrlCDetected === true);
      if (detected) {
        console.log(chalk.green("✅ SUCCESS! Ctrl+C detection is working!"));
        break;
      }
    } catch (error) {
      // Continue waiting
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  console.log(chalk.blue("🎉 Test completed successfully!"));
  console.log(
    chalk.yellow("📝 You can now use the main collector with confidence.")
  );

  // Keep browser open for a moment
  setTimeout(async () => {
    await browser.close();
    console.log(chalk.white("🔒 Test browser closed."));
  }, 3000);
}

if (require.main === module) {
  testCtrlC().catch(console.error);
}
